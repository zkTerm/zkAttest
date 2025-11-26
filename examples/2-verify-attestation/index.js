import { createZkAttestClient } from '@zkterm/zkattest';

async function main() {
  console.log('=== zkAttest Verification Example ===\n');

  const client = createZkAttestClient();

  const mockAttestation = {
    id: 'attest_abc123_xyz789',
    schemaId: 'github_contributor',
    issuer: 'did:zk:issuer123',
    subject: 'did:zk:subject456',
    claims: [
      {
        id: 'repo_count',
        description: 'User has more than 5 public repositories',
        verified: true,
        proofHash: 'a1b2c3d4e5f6',
      },
      {
        id: 'contribution_count',
        description: 'User has made contributions this year',
        verified: true,
        publicValue: 142,
        proofHash: 'f6e5d4c3b2a1',
      },
    ],
    proof: {
      protocol: 'groth16',
      proof: JSON.stringify({
        a: ['0x1234567890abcdef', '0xfedcba0987654321'],
        b: [
          ['0x1111111111111111', '0x2222222222222222'],
          ['0x3333333333333333', '0x4444444444444444'],
        ],
        c: ['0x5555555555555555', '0x6666666666666666'],
      }),
      publicSignals: ['github_contributor', Date.now().toString(), '2', '2'],
      tlsProof: {
        serverName: 'api.github.com',
        timestamp: Date.now(),
        certificateHash: 'cert_hash_example',
        sessionId: 'session_123',
        notarySignature: 'notary_sig_example_'.padEnd(128, '0'),
      },
    },
    issuedAt: Date.now() - 3600000,
    expiresAt: Date.now() + 86400000,
    status: 'verified',
  };

  console.log('Verifying attestation:', mockAttestation.id);
  console.log('Schema:', mockAttestation.schemaId);
  console.log('Claims:', mockAttestation.claims.length);

  const result = await client.verifyAttestation(mockAttestation);

  console.log('\n--- Verification Result ---');
  console.log('Valid:', result.valid);
  console.log('Verified at:', new Date(result.verifiedAt).toISOString());

  if (result.errors) {
    console.log('Errors:', result.errors);
  }

  console.log('\n--- Claim Details ---');
  for (const claim of mockAttestation.claims) {
    console.log(`  ${claim.id}: ${claim.verified ? '✓' : '✗'}`);
    if (claim.publicValue !== undefined) {
      console.log(`    Public value: ${claim.publicValue}`);
    }
  }
}

main().catch(console.error);
