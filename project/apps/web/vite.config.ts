import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Node server (run under Bun); pages render on request.
			adapter: adapter()
		})
	],
	ssr: {
		// Loaded straight from node_modules: Vite's SSR pre-bundling breaks the Prisma 8 pg driver.
		external: [
			'@prisma/orm-postgres',
			'@prisma/orm-target-postgres',
			'@prisma/orm-family-sql',
			'@prisma/orm-framework',
			'pg',
			'lru-cache'
		]
	}
});
