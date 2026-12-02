import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { identityFromVerifiedToken } from './identity.ts';
import { trustedOrigins } from './deployment.ts';
import type { Dependencies, SaveResult } from './handlers.ts';

declare const Deno: { env: { get(name: string): string | undefined } };
function required(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error('Missing server configuration');
  return value;
}

export function runtimeDependencies(): Dependencies {
  const admin = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const configuredOrigins = Deno.env.get('ALLOWED_ORIGINS');
  return {
    allowedOrigins: configuredOrigins === undefined ? trustedOrigins : configuredOrigins.split(',').map(origin => origin.trim()).filter(Boolean),
    async verifyToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      if (error && ((error.status ?? 0) >= 500 || error.name === 'AuthRetryableFetchError'))
        throw new Error('Identity verification unavailable');
      if (error || !data.user) return null;
      return identityFromVerifiedToken(token, data.user.id);
    },
    async actorStatus(identity, requireBeta) {
      const { data, error } = await admin.rpc('finance_actor_status', {
        p_user_id: identity.userId, p_session_id: identity.sessionId, p_require_beta: requireBeta,
      });
      if (error) throw new Error('Identity check unavailable');
      return typeof data === 'string' ? data : 'UNAUTHORIZED';
    },
    async save(identity, expectedRevision, workspace) {
      const { data, error } = await admin.rpc('save_finance_workspace', {
        p_user_id: identity.userId, p_session_id: identity.sessionId,
        p_expected_revision: expectedRevision, p_schema_version: 1, p_data: workspace,
      });
      if (error) throw new Error('Save unavailable');
      return data as SaveResult;
    },
    async revokeSessions(identity) {
      const { error } = await admin.auth.admin.signOut(identity.token, 'global');
      if (error) throw new Error('Session revocation unavailable');
    },
    async deleteUser(identity) {
      const { error } = await admin.auth.admin.deleteUser(identity.userId, false);
      if (error) throw new Error('Account deletion unavailable');
    },
  };
}
