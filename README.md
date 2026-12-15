# RepoLens

Understand the structure behind the source. A development preview of a public GitHub repository explorer.

## Run
Requires Node.js 20+.

```sh
npm install
npm start
```

Open http://localhost:3001. Paste a public GitHub repository URL or explore the built-in example. Optional GITHUB_TOKEN environment variable raises the API quota. Never commit a token.

## Features
- Repository metadata and searchable file paths
- JavaScript/TypeScript AST-based relative import detection
- Interactive local dependency graph
- Reverse dependency traversal for potential change impact
- Sample repository for offline exploration

## Limits
Scans up to 12 small source files per analysis. File roles are heuristic. Dynamic imports with nonliteral paths, aliases and runtime behavior are not fully resolved. Impact estimates are based only on detected edges, not proof of breakage. Local development only.

## Roadmap
React Flow workspace, wider language coverage, function navigation, richer architecture analysis.
