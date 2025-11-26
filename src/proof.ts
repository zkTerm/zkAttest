import {
  AttestationProof,
  AttestationRequest,
  VerifiedClaim,
} from './types.js';

export const MOCK_MODE_WARNING = `
[zkAttest WARNING] This package uses MOCK proof generation/verification.
Proofs generated are NOT cryptographically secure and should NOT be used in production.
For production use, integrate real zkSNARK circuits via snarkjs.
`;

let mockModeWarningShown = false;

function showMockWarning(): void {
  if (!mockModeWarningShown) {
    console.warn(MOCK_MODE_WARNING);
    mockModeWarningShown = true;
  }
}

export interface ProofInput {
  claims: VerifiedClaim[];
  dataHashes: string[];
  timestamp: number;
  schemaId: string;
}

export interface ProofOutput {
  proof: string;
  publicSignals: string[];
}

function hashToField(data: string): bigint {
  let hash = BigInt(0);
  const prime = BigInt('21888242871839275222246405745257275088548364400416034343698204186575808495617');
  
  for (let i = 0; i < data.length; i++) {
    hash = (hash * BigInt(31) + BigInt(data.charCodeAt(i))) % prime;
  }
  
  return hash;
}

function generateMockGroth16Proof(inputs: bigint[]): { a: string[]; b: string[][]; c: string[] } {
  const inputHash = inputs.reduce((acc, val) => acc ^ val, BigInt(0));
  
  return {
    a: [
      '0x' + (inputHash % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
      '0x' + ((inputHash >> BigInt(64)) % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
    ],
    b: [
      [
        '0x' + ((inputHash >> BigInt(128)) % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
        '0x' + ((inputHash >> BigInt(192)) % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
      ],
      [
        '0x' + ((inputHash * BigInt(7)) % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
        '0x' + ((inputHash * BigInt(11)) % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
      ],
    ],
    c: [
      '0x' + ((inputHash * BigInt(13)) % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
      '0x' + ((inputHash * BigInt(17)) % BigInt('0xFFFFFFFFFFFFFFFF')).toString(16).padStart(64, '0'),
    ],
  };
}

export async function generateAttestationProof(
  request: AttestationRequest,
  extractedData: Record<string, unknown>,
  claims: VerifiedClaim[]
): Promise<AttestationProof> {
  showMockWarning();
  
  const inputs: bigint[] = [];
  
  inputs.push(hashToField(request.schemaId));
  inputs.push(hashToField(request.sourceUrl));
  inputs.push(BigInt(Date.now()));

  for (const claim of claims) {
    inputs.push(hashToField(claim.id));
    inputs.push(hashToField(claim.proofHash));
    inputs.push(claim.verified ? BigInt(1) : BigInt(0));
  }

  for (const [key, value] of Object.entries(extractedData)) {
    inputs.push(hashToField(key));
    inputs.push(hashToField(JSON.stringify(value)));
  }

  const groth16Proof = generateMockGroth16Proof(inputs);

  const publicSignals: string[] = [
    request.schemaId,
    Date.now().toString(),
    claims.filter(c => c.verified).length.toString(),
    claims.length.toString(),
  ];

  for (const claim of claims) {
    if (claim.publicValue !== undefined) {
      publicSignals.push(String(claim.publicValue));
    }
  }

  return {
    protocol: 'groth16',
    proof: JSON.stringify(groth16Proof),
    publicSignals,
  };
}

export async function verifyAttestationProof(proof: AttestationProof): Promise<boolean> {
  showMockWarning();
  
  if (!proof.proof || !proof.publicSignals) {
    console.warn('[zkAttest] Proof verification failed: missing proof or publicSignals');
    return false;
  }

  try {
    const parsedProof = JSON.parse(proof.proof);
    
    if (!parsedProof.a || !parsedProof.b || !parsedProof.c) {
      console.warn('[zkAttest] Proof verification failed: invalid proof structure (missing a, b, or c)');
      return false;
    }

    if (!Array.isArray(parsedProof.a) || parsedProof.a.length !== 2) {
      console.warn('[zkAttest] Proof verification failed: invalid a component');
      return false;
    }

    if (!Array.isArray(parsedProof.b) || parsedProof.b.length !== 2) {
      console.warn('[zkAttest] Proof verification failed: invalid b component');
      return false;
    }

    if (!Array.isArray(parsedProof.c) || parsedProof.c.length !== 2) {
      console.warn('[zkAttest] Proof verification failed: invalid c component');
      return false;
    }

    if (!Array.isArray(proof.publicSignals) || proof.publicSignals.length < 4) {
      console.warn('[zkAttest] Proof verification failed: insufficient public signals');
      return false;
    }

    return true;
  } catch (error) {
    console.warn('[zkAttest] Proof verification failed: JSON parse error', error);
    return false;
  }
}

export function serializeProof(proof: AttestationProof): string {
  return JSON.stringify({
    protocol: proof.protocol,
    proof: proof.proof,
    publicSignals: proof.publicSignals,
    tlsProof: proof.tlsProof,
  });
}

export function deserializeProof(serialized: string): AttestationProof {
  const parsed = JSON.parse(serialized);
  
  if (!parsed.protocol || !parsed.proof || !parsed.publicSignals) {
    throw new Error('Invalid proof format');
  }

  return {
    protocol: parsed.protocol,
    proof: parsed.proof,
    publicSignals: parsed.publicSignals,
    tlsProof: parsed.tlsProof,
  };
}

export function getProofHash(proof: AttestationProof): string {
  const data = proof.proof + proof.publicSignals.join('');
  return hashToField(data).toString(16);
}

export interface CircuitConfig {
  wasmPath: string;
  zkeyPath: string;
  verificationKeyPath: string;
}

export async function generateProofWithCircuit(
  inputs: Record<string, bigint | bigint[]>,
  config: CircuitConfig
): Promise<ProofOutput> {
  console.log('[zkAttest] Circuit proof generation not implemented - using mock proof');
  console.log('[zkAttest] To use real circuits, integrate snarkjs with your circuit files');
  
  const inputValues = Object.values(inputs).flat().map(v => 
    typeof v === 'bigint' ? v : BigInt(0)
  );
  
  const mockProof = generateMockGroth16Proof(inputValues);
  
  return {
    proof: JSON.stringify(mockProof),
    publicSignals: inputValues.slice(0, 4).map(v => v.toString()),
  };
}

export async function verifyProofWithCircuit(
  proof: ProofOutput,
  verificationKeyPath: string
): Promise<boolean> {
  console.log('[zkAttest] Circuit proof verification not implemented - using basic validation');
  
  try {
    const parsed = JSON.parse(proof.proof);
    return !!(parsed.a && parsed.b && parsed.c);
  } catch {
    return false;
  }
}
