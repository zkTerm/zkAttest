import { createZkTLSClient, listSchemas } from '@zkterm/zkattest';

async function main() {
  console.log('=== zkTLS Flow Example ===\n');

  console.log('Available predefined schemas:');
  const schemas = listSchemas();
  for (const schema of schemas) {
    console.log(`  - ${schema.id}: ${schema.name} (${schema.provider})`);
  }

  console.log('\n--- Creating zkTLS Session ---');
  
  const zkTLS = createZkTLSClient({
    notaryUrl: 'https://notary.zkpass.io',
    timeout: 30000,
  });

  const session = await zkTLS.createSession('api.example.com');
  console.log('Session created:', session.id);
  console.log('Server:', session.serverName);
  console.log('Status:', session.status);

  console.log('\n--- Making zkTLS Request ---');
  
  const request = await zkTLS.makeRequest(
    session.id,
    'GET',
    'https://api.example.com/user/profile',
    {
      headers: {
        'Authorization': 'Bearer mock_token',
      },
    }
  );

  console.log('Request ID:', request.id);
  console.log('Method:', request.method);
  console.log('URL:', request.url);

  if (request.response) {
    console.log('\n--- Response ---');
    console.log('Status:', request.response.status);
    console.log('Body preview:', request.response.body.substring(0, 100) + '...');
  }

  if (request.proof) {
    console.log('\n--- TLS Proof ---');
    console.log('Server:', request.proof.serverName);
    console.log('Timestamp:', new Date(request.proof.timestamp).toISOString());
    console.log('Certificate Hash:', request.proof.certificateHash.substring(0, 20) + '...');
    console.log('Notary Signature:', request.proof.notarySignature.substring(0, 20) + '...');

    const isValid = await zkTLS.verifyTLSProof(request.proof);
    console.log('Proof Valid:', isValid);
  }

  console.log('\n--- Extracting Data ---');
  
  const selectors = [
    {
      id: 'content',
      type: 'regex',
      path: '>([^<]+)<',
    },
  ];

  const extractedData = await zkTLS.extractData(request.response, selectors);
  console.log('Extracted:', extractedData);

  await zkTLS.closeSession(session.id);
  console.log('\nSession closed');
}

main().catch(console.error);
