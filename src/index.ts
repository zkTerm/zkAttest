export type {
  AttestationType,
  AttestationStatus,
  AttestationSchema,
  ValidationRule,
  AttestationRequest,
  DataSelector,
  DataTransform,
  ClaimDefinition,
  AssertionType,
  Attestation,
  VerifiedClaim,
  AttestationProof,
  TLSProof,
  ZkTLSConfig,
  ZkTLSSession,
  ZkTLSRequest,
  ZkTLSResponse,
  VerificationResult,
  ZkAttestConfig,
  AttestationBuilder,
} from './types.js';

export {
  generateAttestationId,
  generateClaimHash,
  validateSchema,
  validateRequest,
  createAttestation,
  verifyAttestation,
  isAttestationExpired,
  getAttestationStatus,
  AttestationRequestBuilder,
  createAttestationBuilder,
} from './attestation.js';

export {
  generateAttestationProof,
  verifyAttestationProof,
  serializeProof,
  deserializeProof,
  getProofHash,
  generateProofWithCircuit,
  verifyProofWithCircuit,
} from './proof.js';
export type { ProofInput, ProofOutput, CircuitConfig } from './proof.js';

export {
  ZkTLSClient,
  createZkTLSClient,
  getSchema,
  listSchemas,
  PREDEFINED_SCHEMAS,
} from './zktls.js';
export type { ZkPassSchema } from './zktls.js';

export { ZkAttestClient, createZkAttestClient } from './client.js';
