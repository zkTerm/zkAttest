import {
  ZkAttestConfig,
  AttestationRequest,
  Attestation,
  AttestationSchema,
  VerificationResult,
  DataSelector,
  ClaimDefinition,
} from './types.js';
import {
  createAttestation,
  verifyAttestation,
  validateSchema,
  validateRequest,
  createAttestationBuilder,
} from './attestation.js';
import { ZkTLSClient, createZkTLSClient, getSchema, listSchemas } from './zktls.js';

const DEFAULT_CONFIG: ZkAttestConfig = {
  proofSystem: 'groth16',
  cacheTTL: 3600000,
};

export class ZkAttestClient {
  private config: ZkAttestConfig;
  private zkTLSClient: ZkTLSClient;
  private attestationCache: Map<string, { attestation: Attestation; cachedAt: number }> = new Map();
  private schemaRegistry: Map<string, AttestationSchema> = new Map();

  constructor(config: Partial<ZkAttestConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.zkTLSClient = createZkTLSClient(this.config.zkTLS);
  }

  registerSchema(schema: AttestationSchema): void {
    const validation = validateSchema(schema);
    if (!validation.valid) {
      throw new Error(`Invalid schema: ${validation.errors.join(', ')}`);
    }
    this.schemaRegistry.set(schema.id, schema);
  }

  getSchema(schemaId: string): AttestationSchema | undefined {
    return this.schemaRegistry.get(schemaId);
  }

  listSchemas(): AttestationSchema[] {
    return Array.from(this.schemaRegistry.values());
  }

  getPredefinedSchema(schemaId: string) {
    return getSchema(schemaId);
  }

  listPredefinedSchemas() {
    return listSchemas();
  }

  createBuilder() {
    return createAttestationBuilder();
  }

  async createAttestation(
    request: AttestationRequest,
    issuer: string,
    subject: string
  ): Promise<Attestation> {
    const validation = validateRequest(request);
    if (!validation.valid) {
      throw new Error(`Invalid request: ${validation.errors.join(', ')}`);
    }

    console.log(`[zkAttest] Creating attestation for schema: ${request.schemaId}`);

    const session = await this.zkTLSClient.createSession(new URL(request.sourceUrl).hostname);

    try {
      const tlsRequest = await this.zkTLSClient.makeRequest(
        session.id,
        'GET',
        request.sourceUrl
      );

      if (!tlsRequest.response) {
        throw new Error('Failed to get response from source');
      }

      const extractedData = await this.zkTLSClient.extractData(
        tlsRequest.response,
        request.selectors
      );

      console.log('[zkAttest] Extracted data:', extractedData);

      const attestation = await createAttestation(
        request,
        extractedData,
        issuer,
        subject
      );

      if (tlsRequest.proof) {
        attestation.proof.tlsProof = tlsRequest.proof;
      }

      this.cacheAttestation(attestation);

      return attestation;
    } finally {
      await this.zkTLSClient.closeSession(session.id);
    }
  }

  async verifyAttestation(attestation: Attestation): Promise<VerificationResult> {
    console.log(`[zkAttest] Verifying attestation: ${attestation.id}`);

    const result = await verifyAttestation(attestation);

    if (result.valid && attestation.proof.tlsProof) {
      const tlsValid = await this.zkTLSClient.verifyTLSProof(attestation.proof.tlsProof);
      if (!tlsValid) {
        return {
          valid: false,
          errors: ['TLS proof verification failed'],
          verifiedAt: Date.now(),
        };
      }
    }

    return result;
  }

  async attestIdentity(
    sourceUrl: string,
    claims: Array<{
      id: string;
      description: string;
      selector: DataSelector;
      assertion: ClaimDefinition['assertion'];
      publicOutput?: boolean;
    }>,
    options: {
      issuer: string;
      subject: string;
      expiresIn?: number;
      metadata?: Record<string, unknown>;
    }
  ): Promise<Attestation> {
    const schema: AttestationSchema = {
      id: `identity_${Date.now()}`,
      name: 'Identity Attestation',
      description: 'Privacy-preserving identity verification',
      type: 'identity',
      requiredFields: claims.map(c => c.id),
    };

    this.registerSchema(schema);

    const selectors: DataSelector[] = claims.map(c => c.selector);
    const claimDefs: ClaimDefinition[] = claims.map(c => ({
      id: c.id,
      description: c.description,
      selectorId: c.selector.id,
      assertion: c.assertion,
      publicOutput: c.publicOutput ?? false,
    }));

    const request: AttestationRequest = {
      schemaId: schema.id,
      sourceUrl,
      selectors,
      claims: claimDefs,
      expiresAt: options.expiresIn ? Date.now() + options.expiresIn : undefined,
      metadata: options.metadata,
    };

    return this.createAttestation(request, options.issuer, options.subject);
  }

  async attestOwnership(
    sourceUrl: string,
    assetSelector: DataSelector,
    ownerSelector: DataSelector,
    options: {
      issuer: string;
      subject: string;
      assetDescription?: string;
    }
  ): Promise<Attestation> {
    const schema: AttestationSchema = {
      id: `ownership_${Date.now()}`,
      name: 'Ownership Attestation',
      description: 'Proves ownership of an asset without revealing details',
      type: 'ownership',
      requiredFields: ['asset', 'owner'],
    };

    this.registerSchema(schema);

    const request: AttestationRequest = {
      schemaId: schema.id,
      sourceUrl,
      selectors: [assetSelector, ownerSelector],
      claims: [
        {
          id: 'asset_exists',
          description: options.assetDescription || 'Asset ownership proof',
          selectorId: assetSelector.id,
          assertion: { type: 'exists' },
          publicOutput: false,
        },
        {
          id: 'owner_matches',
          description: 'Owner verification',
          selectorId: ownerSelector.id,
          assertion: { type: 'exists' },
          publicOutput: false,
        },
      ],
    };

    return this.createAttestation(request, options.issuer, options.subject);
  }

  async attestCredential(
    sourceUrl: string,
    credentialSelector: DataSelector,
    minimumValue: number,
    options: {
      issuer: string;
      subject: string;
      credentialType: string;
    }
  ): Promise<Attestation> {
    const schema: AttestationSchema = {
      id: `credential_${Date.now()}`,
      name: options.credentialType,
      description: `Credential attestation: ${options.credentialType}`,
      type: 'credential',
      requiredFields: ['credential_value'],
    };

    this.registerSchema(schema);

    const request: AttestationRequest = {
      schemaId: schema.id,
      sourceUrl,
      selectors: [credentialSelector],
      claims: [
        {
          id: 'meets_minimum',
          description: `Value meets minimum threshold of ${minimumValue}`,
          selectorId: credentialSelector.id,
          assertion: { type: 'greater_than', value: minimumValue },
          publicOutput: false,
        },
      ],
    };

    return this.createAttestation(request, options.issuer, options.subject);
  }

  private cacheAttestation(attestation: Attestation): void {
    this.attestationCache.set(attestation.id, {
      attestation,
      cachedAt: Date.now(),
    });
  }

  getCachedAttestation(id: string): Attestation | undefined {
    const cached = this.attestationCache.get(id);
    if (!cached) return undefined;

    const ttl = this.config.cacheTTL || DEFAULT_CONFIG.cacheTTL!;
    if (Date.now() - cached.cachedAt > ttl) {
      this.attestationCache.delete(id);
      return undefined;
    }

    return cached.attestation;
  }

  clearCache(): void {
    this.attestationCache.clear();
  }

  getZkTLSClient(): ZkTLSClient {
    return this.zkTLSClient;
  }
}

export function createZkAttestClient(config?: Partial<ZkAttestConfig>): ZkAttestClient {
  return new ZkAttestClient(config);
}
