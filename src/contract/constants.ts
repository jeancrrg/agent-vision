export type WaitKind = 'permission' | 'question' | 'plan';
export type InterruptOrigin = 'user' | 'session' | 'system' | 'other';
export type InterruptReason = 'stop' | 'permission_denied' | 'rewind' | 'other';
export type TurnError =
	| 'rate_limit'
	| 'authentication_failed'
	| 'oauth_org_not_allowed'
	| 'account_on_hold'
	| 'billing_error'
	| 'invalid_request'
	| 'model_not_found'
	| 'server_error'
	| 'max_output_tokens'
	| 'cloud_credential_error'
	| 'unknown';

export const LINE_LIMIT_BYTES: number = 4096;
export const TEXT_LIMIT: number = 128;
export const RUNNING_AGENTS_LIMIT: number = 1000;

export const WAIT_KINDS: readonly WaitKind[] = ['permission', 'question', 'plan'];
export const INTERRUPT_ORIGINS: readonly InterruptOrigin[] = ['user', 'session', 'system', 'other'];
export const INTERRUPT_REASONS: readonly InterruptReason[] = [
	'stop',
	'permission_denied',
	'rewind',
	'other',
];
export const TURN_ERRORS: readonly TurnError[] = [
	'rate_limit',
	'authentication_failed',
	'oauth_org_not_allowed',
	'account_on_hold',
	'billing_error',
	'invalid_request',
	'model_not_found',
	'server_error',
	'max_output_tokens',
	'cloud_credential_error',
	'unknown',
];
