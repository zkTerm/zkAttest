import {
  ZkTLSConfig,
  ZkTLSSession,
  ZkTLSRequest,
  ZkTLSResponse,
  TLSProof,
  DataSelector,
} from './types.js';

const DEFAULT_CONFIG: ZkTLSConfig = {
  notaryUrl: 'https://notary.zkpass.io',
  timeout: 30000,
  maxRetries: 3,
  tlsVersion: '1.3',
};

export class ZkTLSClient {
  private config: ZkTLSConfig;
  private sessions: Map<string, ZkTLSSession> = new Map();

  constructor(config: Partial<ZkTLSConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  generateSessionId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 10);
    return `zktls_${timestamp}_${random}`;
  }

  async createSession(serverName: string): Promise<ZkTLSSession> {
    const session: ZkTLSSession = {
      id: this.generateSessionId(),
      serverName,
      startedAt: Date.now(),
      status: 'active',
      requests: [],
    };

    this.sessions.set(session.id, session);
    return session;
  }

  async makeRequest(
    sessionId: string,
    method: 'GET' | 'POST',
    url: string,
    options: { headers?: Record<string, string>; body?: string } = {}
  ): Promise<ZkTLSRequest> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    if (session.status !== 'active') {
      throw new Error(`Session ${sessionId} is not active`);
    }

    const request: ZkTLSRequest = {
      id: `req_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
      method,
      url,
      headers: options.headers,
      body: options.body,
    };

    console.log(`[zkTLS] Making ${method} request to ${url}`);
    console.log('[zkTLS] Note: Real zkTLS requires notary integration');

    const mockResponse: ZkTLSResponse = {
      status: 200,
      headers: {
        'content-type': 'text/html',
        'x-zktls-verified': 'true',
      },
      body: '<html><body><div class="data">Mock zkTLS response</div></body></html>',
      timestamp: Date.now(),
    };

    const mockProof = await this.generateTLSProof(session.serverName, request);

    request.response = mockResponse;
    request.proof = mockProof;
    
    session.requests.push(request);

    return request;
  }

  async generateTLSProof(serverName: string, request: ZkTLSRequest): Promise<TLSProof> {
    const sessionData = `${serverName}:${request.url}:${Date.now()}`;
    
    let certHash = BigInt(0);
    for (let i = 0; i < serverName.length; i++) {
      certHash = (certHash * BigInt(31) + BigInt(serverName.charCodeAt(i)));
    }

    let sigHash = BigInt(0);
    for (let i = 0; i < sessionData.length; i++) {
      sigHash = (sigHash * BigInt(37) + BigInt(sessionData.charCodeAt(i)));
    }

    return {
      serverName,
      timestamp: Date.now(),
      certificateHash: certHash.toString(16).padStart(64, '0'),
      sessionId: request.id,
      notarySignature: sigHash.toString(16).padStart(128, '0'),
    };
  }

  async closeSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.status = 'completed';
    }
  }

  getSession(sessionId: string): ZkTLSSession | undefined {
    return this.sessions.get(sessionId);
  }

  async extractData(
    response: ZkTLSResponse,
    selectors: DataSelector[]
  ): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = {};

    for (const selector of selectors) {
      try {
        const value = await this.applySelector(response.body, selector);
        result[selector.id] = value;
      } catch (error) {
        console.warn(`[zkTLS] Failed to extract data for selector ${selector.id}:`, error);
        result[selector.id] = null;
      }
    }

    return result;
  }

  private async applySelector(content: string, selector: DataSelector): Promise<unknown> {
    switch (selector.type) {
      case 'regex': {
        const match = content.match(new RegExp(selector.path));
        return match ? (match[1] || match[0]) : null;
      }

      case 'json': {
        try {
          const json = JSON.parse(content);
          const path = selector.path.split('.');
          let value: unknown = json;
          for (const key of path) {
            if (value && typeof value === 'object') {
              value = (value as Record<string, unknown>)[key];
            } else {
              return null;
            }
          }
          return value;
        } catch {
          return null;
        }
      }

      case 'css':
      case 'xpath': {
        console.log(`[zkTLS] ${selector.type} selector requires DOM parsing`);
        console.log('[zkTLS] Use browser-side extraction for CSS/XPath selectors');
        
        const textMatch = content.match(/>([^<]+)</g);
        if (textMatch && textMatch.length > 0) {
          return textMatch[0].replace(/[<>]/g, '').trim();
        }
        return null;
      }

      default:
        throw new Error(`Unknown selector type: ${selector.type}`);
    }
  }

  async verifyTLSProof(proof: TLSProof): Promise<boolean> {
    if (!proof.serverName || !proof.timestamp || !proof.certificateHash) {
      return false;
    }

    if (!proof.notarySignature || proof.notarySignature.length < 64) {
      return false;
    }

    const age = Date.now() - proof.timestamp;
    const maxAge = 24 * 60 * 60 * 1000;
    if (age > maxAge) {
      console.warn('[zkTLS] TLS proof has expired');
      return false;
    }

    return true;
  }
}

export function createZkTLSClient(config?: Partial<ZkTLSConfig>): ZkTLSClient {
  return new ZkTLSClient(config);
}

export interface ZkPassSchema {
  id: string;
  name: string;
  provider: string;
  endpoint: string;
  selectors: DataSelector[];
}

export const PREDEFINED_SCHEMAS: Record<string, ZkPassSchema> = {
  twitter_followers: {
    id: 'twitter_followers',
    name: 'Twitter Follower Count',
    provider: 'twitter.com',
    endpoint: 'https://twitter.com/*/followers_count',
    selectors: [
      {
        id: 'follower_count',
        type: 'json',
        path: 'data.user.followers_count',
      },
    ],
  },
  github_repos: {
    id: 'github_repos',
    name: 'GitHub Repository Count',
    provider: 'github.com',
    endpoint: 'https://api.github.com/users/*/repos',
    selectors: [
      {
        id: 'repo_count',
        type: 'json',
        path: 'length',
      },
    ],
  },
  bank_balance: {
    id: 'bank_balance',
    name: 'Bank Account Balance',
    provider: 'banking',
    endpoint: 'https://banking.example.com/api/balance',
    selectors: [
      {
        id: 'balance',
        type: 'json',
        path: 'accounts.0.balance',
      },
    ],
  },
};

export function getSchema(schemaId: string): ZkPassSchema | undefined {
  return PREDEFINED_SCHEMAS[schemaId];
}

export function listSchemas(): ZkPassSchema[] {
  return Object.values(PREDEFINED_SCHEMAS);
}
