type CspTag = {
	tag: 'meta';
	attrs: { 'http-equiv': 'Content-Security-Policy'; content: string };
	injectTo: 'head-prepend';
};

interface CspMetaPlugin {
	name: string;
	apply: 'build';
	transformIndexHtml: () => CspTag[];
}

function metaPolicy(headerPolicy: string): string {
	return headerPolicy
		.split(';')
		.map((directive: string) => directive.trim())
		.filter((directive: string) => directive && !directive.startsWith('frame-ancestors'))
		.join('; ');
}

export function cspMetaPlugin(headerPolicy: string): CspMetaPlugin {
	return {
		name: 'agent-vision:csp-meta',
		apply: 'build' as const,
		transformIndexHtml: () => [
			{
				tag: 'meta',
				attrs: {
					'http-equiv': 'Content-Security-Policy',
					content: metaPolicy(headerPolicy),
				},
				injectTo: 'head-prepend' as const,
			},
		],
	};
}
