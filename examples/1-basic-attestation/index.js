import { createZkAttestClient, createAttestationBuilder } from '@zkterm/zkattest';

async function main() {
  console.log('=== zkAttest Basic Example ===\n');

  const client = createZkAttestClient();

  const schema = {
    id: 'twitter_verified',
    name: 'Twitter Verification',
    description: 'Proves Twitter account ownership and follower count',
    type: 'social',
    requiredFields: ['username', 'follower_count'],
  };

  client.registerSchema(schema);
  console.log('Schema registered:', schema.id);

  const request = createAttestationBuilder()
    .setSchema(schema)
    .setSource('https://twitter.com/example_user')
    .addSelector({
      id: 'username',
      type: 'json',
      path: 'data.user.screen_name',
    })
    .addSelector({
      id: 'followers',
      type: 'json',
      path: 'data.user.followers_count',
    })
    .addClaim({
      id: 'has_followers',
      description: 'User has more than 100 followers',
      selectorId: 'followers',
      assertion: { type: 'greater_than', value: 100 },
      publicOutput: false,
    })
    .addClaim({
      id: 'username_exists',
      description: 'Username exists',
      selectorId: 'username',
      assertion: { type: 'exists' },
      publicOutput: true,
    })
    .setExpiry(Date.now() + 86400000)
    .build();

  console.log('\nAttestation Request:', JSON.stringify(request, null, 2));

  console.log('\nNote: This example uses mock data.');
  console.log('In production, zkTLS will fetch real data from the source.');
}

main().catch(console.error);
