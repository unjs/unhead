import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as yaml from 'js-yaml'
import { x } from 'tinyexec'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { getPackageExportsManifest } from 'vitest-package-exports'

interface WorkspacePackage {
  name: string
  path: string
  private?: boolean
}

interface PackageJson {
  exports?: Record<string, unknown>
  types?: string
  typesVersions?: Record<string, Record<string, string[]>>
  typings?: string
}

function hasTypesExport(value: unknown): value is { types: string } {
  return !!value && typeof value === 'object' && !Array.isArray(value) && typeof (value as { types?: unknown }).types === 'string'
}

function hasTypeDeclaration(packagePath: string, typePath: string) {
  const candidates = typePath.endsWith('.d.ts')
    ? [typePath]
    : [
        `${typePath}.d.ts`,
        join(typePath, 'index.d.ts'),
      ]
  return candidates.some(candidate => existsSync(join(packagePath, candidate)))
}

function getDeclaredValueExports(files: string[]) {
  const program = ts.createProgram(files, { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, noEmit: true, skipLibCheck: true })
  const checker = program.getTypeChecker()
  return new Map(files.map((file) => {
    const moduleSymbol = checker.getSymbolAtLocation(program.getSourceFile(file)!)
    const names = moduleSymbol
      ? checker.getExportsOfModule(moduleSymbol)
          .filter(symbol => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol).flags & ts.SymbolFlags.Value)
          .map(symbol => symbol.name)
      : []
    return [file, names]
  }))
}

describe('exports-snapshot', async () => {
  const packages: WorkspacePackage[] = JSON.parse(
    await x('pnpm', ['ls', '-r', '--json', '--depth', '-1']).then(r => r.stdout),
  )

  for (const pkg of packages) {
    if (pkg.private || pkg.path.includes('packages-aliased') || pkg.name === '@unhead/angular')
      continue
    it(`${pkg.name}`, async () => {
      const manifest = await getPackageExportsManifest({
        importMode: 'dist',
        cwd: pkg.path,
      })
      await expect(yaml.dump(manifest.exports, { sortKeys: (a, b) => a.localeCompare(b) }))
        .toMatchFileSnapshot(`./exports/${pkg.name.split('/').pop()}.yaml`)
    })
  }
})

describe('declared value exports exist at runtime', async () => {
  const packages: WorkspacePackage[] = JSON.parse(
    await x('pnpm', ['ls', '-r', '--json', '--depth', '-1']).then(r => r.stdout),
  )

  for (const pkg of packages) {
    if (pkg.private || pkg.path.includes('packages-aliased') || pkg.name === '@unhead/angular')
      continue
    it(`${pkg.name}`, async () => {
      const packageJson = JSON.parse(readFileSync(join(pkg.path, 'package.json'), 'utf8')) as PackageJson
      const { exports: runtimeExports } = await getPackageExportsManifest({ importMode: 'dist', cwd: pkg.path })
      const entries = Object.entries(packageJson.exports || {})
        .filter((entry): entry is [string, { types: string }] => hasTypesExport(entry[1]) && !!runtimeExports[entry[0]])
        .map(([name, value]) => [name, join(pkg.path, value.types)] as const)
      const declared = getDeclaredValueExports(entries.map(([, file]) => file))
      const missing = Object.fromEntries(entries
        .map(([name, file]) => [name, declared.get(file)!.filter(value => !(value in runtimeExports[name]!))] as const)
        .filter(([, values]) => values.length))
      expect(missing).toEqual({})
    })
  }
})

describe('package type paths', async () => {
  const packages: WorkspacePackage[] = JSON.parse(
    await x('pnpm', ['ls', '-r', '--json', '--depth', '-1']).then(r => r.stdout),
  )

  for (const pkg of packages) {
    if (pkg.private || pkg.path.includes('packages-aliased'))
      continue
    it(`${pkg.name} references existing type files`, () => {
      const packageJson = JSON.parse(readFileSync(join(pkg.path, 'package.json'), 'utf8')) as PackageJson
      const typePaths: { label: string, path: string }[] = []

      if (packageJson.types)
        typePaths.push({ label: 'types', path: packageJson.types })
      if (packageJson.typings)
        typePaths.push({ label: 'typings', path: packageJson.typings })

      for (const [name, value] of Object.entries(packageJson.exports || {})) {
        if (hasTypesExport(value))
          typePaths.push({ label: `exports ${name}`, path: value.types })
      }

      for (const [range, mappings] of Object.entries(packageJson.typesVersions || {})) {
        for (const [specifier, mappedPaths] of Object.entries(mappings)) {
          for (const mappedPath of mappedPaths)
            typePaths.push({ label: `typesVersions ${range} ${specifier}`, path: mappedPath })
        }
      }

      const missing = typePaths
        .filter(typePath => !hasTypeDeclaration(pkg.path, typePath.path))
        .map(typePath => `${typePath.label}: ${typePath.path}`)
      expect(missing).toEqual([])
    })
  }
})

describe('node compatibility exports', () => {
  it('keeps the server entry traceable from unhead/scripts', () => {
    const packagePath = join(import.meta.dirname, '../packages/unhead')
    const packageJson = JSON.parse(readFileSync(join(packagePath, 'package.json'), 'utf8'))
    const scriptsExport = packageJson.exports['./scripts']

    expect(scriptsExport.node).toBe('./dist/scripts.node.mjs')
    expect(scriptsExport.default).toBe('./dist/scripts.mjs')
    expect(readFileSync(join(packagePath, scriptsExport.node), 'utf8')).toContain('import \'unhead/server\';')
  })
})
