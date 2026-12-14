import { defineConfig } from 'orval';

// Regenerate with `pnpm api:gen` after changing the Go API.
export default defineConfig({
  potatoes: {
    input: { target: './backend/openapi.json' },
    output: {
      mode: 'single',
      target: './src/api/generated/endpoints.ts',
      schemas: './src/api/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      // Metro resolves extensionless imports; don't let tsconfig's allowImportingTsExtensions
      // (there for `node --test`) add `.ts` to every generated import.
      tsconfig: { compilerOptions: { module: 'preserve', moduleResolution: 'bundler' } },
      override: {
        mutator: { path: './src/api/client.ts', name: 'customFetch' },
        // Hooks return the response body directly; errors throw ApiError.
        fetch: { includeHttpResponseReturnType: false },
      },
    },
  },
});
