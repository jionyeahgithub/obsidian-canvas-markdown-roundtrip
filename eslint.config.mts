import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(
	globalIgnores([
		'node_modules',
		'dist',
		'artifacts',
		'test-vault',
		'.canvas-markdown-roundtrip',
		'esbuild.config.mjs',
		'scripts/*.mjs',
		'vitest.config.ts',
		'version-bump.mjs',
		'versions.json',
		'main.js',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
				...globals.node,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.mts', 'manifest.json'],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		files: ['tests/**/*.ts', 'scripts/**/*.ts'],
		rules: {
			// Tests use controlled fake file objects with the same narrow shape.
			'obsidianmd/no-tfile-tfolder-cast': 'off',
		},
	},
	{
		files: ['scripts/**/*.ts'],
		rules: {
			// Repository scripts run in Node, never inside the mobile plugin.
			'obsidianmd/no-nodejs-modules': 'off',
			'obsidianmd/rule-custom-message': 'off',
		},
	},
);
