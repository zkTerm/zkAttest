# @zkterm/zkattest

Privacy-preserving data attestation using zkPass zkTLS. Generate cryptographic proofs of real-world data from any website without revealing the underlying information.

> **Note**: This package currently uses **mock proof generation** for development and testing purposes. The proofs generated are NOT cryptographically secure. For production use, integrate real zkSNARK circuits via snarkjs.

## Features

- **zkTLS Integration**: Fetch data from any website with cryptographic proof of authenticity
- **Privacy-Preserving**: Prove statements about data without revealing the data itself
- **Flexible Schemas**: Define custom attestation schemas for any use case
- **Groth16 Proofs**: Generate and verify zero-knowledge proofs
- **Builder Pattern**: Fluent API for constructing attestation requests

## Installation

```bash
npm install @zkterm/zkattest
```

## Quick Start

```javascript
import { createZkAttestClient, createAttestationBuilder } from '@zkterm/zkattest';

// Create client
const client = createZkAttestClient();

// Register a schema
client.registerSchema({
  id: 'twitter_followers',
  name: 'Twitter Follower Count',
  description: 'Proves follower count threshold',
  type: 'social',
  requiredFields: ['follower_count'],
});

// Build attestation request
const request = createAttestationBuilder()
  .setSchema(client.getSchema('twitter_followers'))
  .setSource('https://twitter.com/user')
  .addSelector({
    id: 'followers',
    type: 'json',
    path: 'data.user.followers_count',
  })
  .addClaim({
    id: 'has_1k_followers',
    description: 'User has more than 1000 followers',
    selectorId: 'followers',
    assertion: { type: 'greater_than', value: 1000 },
    publicOutput: false, // Keep actual count private
  })
  .build();

// Create attestation
const attestation = await client.createAttestation(
  request,
  'did:zk:issuer',
  'did:zk:subject'
);

console.log('Attestation created:', attestation.id);
console.log('Status:', attestation.status);
```

## Core Concepts

### Attestation Types

- `identity` - Identity verification
- `credential` - Credential attestation (degrees, certifications)
- `ownership` - Asset ownership proofs
- `membership` - Group membership verification
- `financial` - Financial attestations
- `social` - Social media attestations
- `custom` - Custom attestation types

### Data Selectors

Extract data from responses using:

- `json` - JSON path extraction
- `css` - CSS selector (browser-side)
- `xpath` - XPath selector (browser-side)
- `regex` - Regular expression matching

### Assertion Types

Define what to prove about extracted data:

```javascript
// Exact match
{ type: 'equals', value: 'verified' }

// Numeric comparisons
{ type: 'greater_than', value: 1000 }
{ type: 'less_than', value: 100 }
{ type: 'in_range', min: 18, max: 65 }

// String matching
{ type: 'contains', value: 'premium' }
{ type: 'matches', pattern: '^[A-Z]{2}\\d{6}$' }

// Existence
{ type: 'exists' }

// Set membership
{ type: 'membership', set: ['gold', 'platinum', 'diamond'] }
```

## API Reference

### ZkAttestClient

```javascript
import { createZkAttestClient } from '@zkterm/zkattest';

const client = createZkAttestClient({
  zkTLS: {
    notaryUrl: 'https://notary.zkpass.io',
    timeout: 30000,
  },
  proofSystem: 'groth16',
});

// Register schemas
client.registerSchema(schema);

// Create attestations
const attestation = await client.createAttestation(request, issuer, subject);

// Verify attestations
const result = await client.verifyAttestation(attestation);
```

### ZkTLSClient

```javascript
import { createZkTLSClient } from '@zkterm/zkattest';

const zkTLS = createZkTLSClient();

// Create session
const session = await zkTLS.createSession('api.example.com');

// Make verified request
const request = await zkTLS.makeRequest(session.id, 'GET', url);

// Extract data
const data = await zkTLS.extractData(request.response, selectors);

// Verify TLS proof
const isValid = await zkTLS.verifyTLSProof(request.proof);
```

### Convenience Methods

```javascript
// Identity attestation
const attestation = await client.attestIdentity(
  'https://provider.com/profile',
  [
    {
      id: 'age_verified',
      description: 'User is over 18',
      selector: { id: 'age', type: 'json', path: 'user.age' },
      assertion: { type: 'greater_than', value: 18 },
    },
  ],
  { issuer: 'did:zk:issuer', subject: 'did:zk:subject' }
);

// Ownership attestation
const ownership = await client.attestOwnership(
  'https://wallet.example.com/assets',
  { id: 'asset', type: 'json', path: 'assets.0.id' },
  { id: 'owner', type: 'json', path: 'owner.address' },
  { issuer: 'did:zk:issuer', subject: 'did:zk:subject' }
);

// Credential attestation
const credential = await client.attestCredential(
  'https://bank.example.com/balance',
  { id: 'balance', type: 'json', path: 'account.balance' },
  10000, // minimum value
  { 
    issuer: 'did:zk:issuer', 
    subject: 'did:zk:subject',
    credentialType: 'Bank Balance',
  }
);
```

## Predefined Schemas

```javascript
import { listSchemas, getSchema } from '@zkterm/zkattest';

// List all predefined schemas
const schemas = listSchemas();

// Get specific schema
const twitterSchema = getSchema('twitter_followers');
const githubSchema = getSchema('github_repos');
const bankSchema = getSchema('bank_balance');
```

## Use Cases

### Social Media Verification
Prove you have a certain number of followers without revealing your exact count or username.

### Age Verification
Prove you're over 18 without revealing your birthdate.

### Financial Attestation
Prove you have sufficient funds without revealing your balance.

### Credential Verification
Prove you have a valid credential without revealing the credential details.

### Asset Ownership
Prove you own an asset without revealing which specific asset.

## Examples

See the `examples/` directory for complete working examples:

- `1-basic-attestation/` - Creating attestation requests
- `2-verify-attestation/` - Verifying attestations
- `3-zktls-flow/` - Working with zkTLS directly

## Security Considerations

1. **Client-Side Execution**: Sensitive operations happen client-side
2. **Notary Trust**: zkTLS relies on notary for TLS proof generation
3. **Schema Validation**: Always validate schemas before use
4. **Proof Verification**: Always verify proofs before trusting attestations

## License

MIT License - see LICENSE file for details.

## Links

- [zkTerm](https://zkterm.io)
- [Documentation](https://docs.zkterm.io/zkattest)
- [GitHub](https://github.com/zkterm/zkattest)
