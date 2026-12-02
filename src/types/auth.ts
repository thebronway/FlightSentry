import { SqlBool } from './flight';

export interface AuthConfig {
  id: number;
  enabled: SqlBool;
  username: string;
  passwordHash: string | null;
  passwordSalt: string | null;
  sessionDurationDays: number;
  updatedAt: string;
}

export interface AuthSession {
  id: string;
  username: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  revokedAt?: string | null;
}

export interface AuthSessionPublic {
  id: string;
  username: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AuthPasskey {
  id: number;
  credentialId: string;
  publicKey: string;
  counter: number;
  transports?: string | null;
  deviceType?: string | null;
  backedUp: SqlBool;
  name: string;
  createdAt: string;
  lastUsedAt?: string | null;
}

export interface AuthPasskeyPublic {
  id: number;
  credentialId: string;
  deviceType: string | null;
  backedUp: boolean;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface AuthStatusResponse {
  authEnabled: boolean;
  authenticated: boolean;
  username: string;
  envManaged: boolean;
  hasPassword: boolean;
  hasPasskeys: boolean;
  passkeyCount: number;
  currentSessionId: string | null;
  sessionDurationDays: number;
}

export type AuthMethod = 'disabled' | 'session' | 'bearer';

export type ApiKeyScope = 'read' | 'write' | 'admin';

export interface ApiKeyRecord {
  id: number;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string; // JSON array of ApiKeyScope
  expiresAt?: string | null;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface ApiKeyPublic {
  id: number;
  name: string;
  keyPrefix: string;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  isExpired: boolean;
  isRevoked: boolean;
}

export interface ApiRequestLog {
  id: number;
  apiKeyId?: number | null;
  keyPrefix?: string | null;
  method: string;
  path: string;
  statusCode: number;
  ipAddress?: string | null;
  durationMs?: number | null;
  createdAt: string;
}

export interface PublicApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface AuthContext {
  authenticated: boolean;
  method: AuthMethod;
  username?: string;
  sessionId?: string;
  apiKeyId?: number;
  apiKeyPrefix?: string;
  scopes?: ApiKeyScope[];
}