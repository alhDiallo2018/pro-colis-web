import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

// Le vérificateur Flutter reconstruit les routes montées dans Express et
// vérifie ses propres appels avant de transmettre l'inventaire au web.
const root = fileURLToPath(new URL('../', import.meta.url))
const mobileRoot = process.env.PROCOLIS_MOBILE_DIR || path.resolve(root, '../../Mobile/ProColis')
const result = execFileSync(
  process.execPath,
  [path.join(mobileRoot, 'tool/verify_api_contract.mjs'), '--json'],
  {
    encoding: 'utf8',
    env: {
      ...process.env,
      PROCOLIS_API_DIR: process.env.PROCOLIS_API_DIR || path.resolve(root, '../ProColis-Api'),
    },
  },
)
const { backend, mobile } = JSON.parse(result)
const web = new Map()
const dynamic = []
const verbs = ['get', 'post', 'patch', 'put', 'delete']

// On ne résout que les symboles locaux. Les types littéraux donnent notamment
// les étapes de livraison et les référentiels, y compris après un contrôle de rôle.
const files = readdirSync(path.join(root, 'src'), { recursive: true })
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|__tests__/.test(file))
  .map((file) => path.join(root, 'src', file))
const program = ts.createProgram(files, { noResolve: true, noLib: true, jsx: ts.JsxEmit.Preserve })
const checker = program.getTypeChecker()

function combine(left, right) {
  return left.flatMap((prefix) => right.map((suffix) => prefix + suffix))
}

// Déplier les constantes, concaténations et ternaires sans exécuter de code
// de l'application. Les identifiants de colis restent des segments variables.
function paths(expr, depth = 0) {
  if (!expr || depth > 12) return [':param']
  const expand = (item) => paths(item, depth + 1)
  if (ts.isStringLiteralLike(expr)) return [expr.text]
  if (ts.isParenthesizedExpression(expr)) return expand(expr.expression)
  if (ts.isConditionalExpression(expr)) return [...expand(expr.whenTrue), ...expand(expr.whenFalse)]
  if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.PlusToken)
    return combine(expand(expr.left), expand(expr.right))
  if (ts.isTemplateExpression(expr)) {
    return expr.templateSpans.reduce(
      (prefix, span) => combine(prefix, expand(span.expression)).map((value) => value + span.literal.text),
      [expr.head.text],
    )
  }
  if (ts.isIdentifier(expr)) {
    const declaration = checker.getSymbolAtLocation(expr)?.valueDeclaration
    if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer)
      return expand(declaration.initializer)
    const type = checker.getTypeAtLocation(expr)
    if (type.isUnion() && type.types.every((t) => t.isStringLiteral())) return type.types.map((t) => t.value)
  }
  if (ts.isElementAccessExpression(expr)) {
    const init = checker.getSymbolAtLocation(expr.expression)?.valueDeclaration?.initializer
    if (init && ts.isObjectLiteralExpression(init))
      return init.properties.flatMap((p) => expand(p.initializer))
  }
  if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression)) {
    const fn = checker.getSymbolAtLocation(expr.expression)?.valueDeclaration?.initializer
    if (fn && ts.isArrowFunction(fn) && !ts.isBlock(fn.body)) return expand(fn.body)
  }
  return [':param']
}

function inspect(tree) {
  const file = path.relative(root, tree.fileName)
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const fn = node.expression
      const direct =
        ts.isPropertyAccessExpression(fn) &&
        fn.expression.getText(tree) === 'api' &&
        verbs.includes(fn.name.text)
      // Ce hook GET accepte l'URL en premier argument. Vérifier ses appelants.
      const feed = ts.isIdentifier(fn) && fn.text === 'useFreshFeed'
      if (feed || direct) {
        const method = feed ? 'GET' : fn.name.text.toUpperCase()
        const arg = node.arguments[0]
        if (file.endsWith('useFreshFeed.ts') && arg?.getText(tree) === 'url' && method === 'GET') return
        for (const route of new Set(paths(arg))) {
          const normalized = route.split('?')[0].replace(/\/$/, '')
          if (!normalized.startsWith('/') || /^\/:param|[^/]:param|:param[^/]/.test(normalized))
            dynamic.push([file, method, arg?.getText(tree)])
          else web.set(method + ' ' + normalized, file)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
}
for (const file of files) inspect(program.getSourceFile(file))

// Cet inventaire versionné est indépendant du résultat de l'analyse courante.
// Un simple calcul d'intersection au moment du test laisserait disparaître
// silencieusement une opération supprimée sur une interface ou sur les deux.
const shared = readFileSync(new URL('./shared-api-contracts.txt', import.meta.url), 'utf8')
  .split(/\r?\n/)
  .filter((line) => line.trim() && !line.startsWith('#'))
  .flatMap((line) => {
    const [route, ...methods] = line.trim().split(/\s+/)
    if (!route.startsWith('/') || !methods.length) throw Error('Contrat incorrect ' + line)
    return methods.map((method) => method + ' ' + route)
  })
if (!shared.length || new Set(shared).size !== shared.length) throw Error('Inventaire vide ou en double')
for (const key of shared) if (!web.has(key)) console.error('Absent du contrat Web/PWA', key)
// Express accepte aussi des segments littéraux sur une partie paramétrée,
// par exemple les vues « front » et « back » de /documents/:id/:side.
const routes = backend.map((key) => key.split('/'))
function hasRoute(key) {
  const segments = key.split('/')
  return routes.some(
    (route) =>
      route.length === segments.length &&
      route.every((part, index) => part === segments[index] || (part === ':param' && segments[index] !== '')),
  )
}
const missing = [...web].filter(([key]) => !hasRoute(key))
for (const [key, file] of missing) console.error(key, file)
for (const key of shared) if (!mobile.includes(key)) console.error('Absent du contrat Flutter', key)
for (const item of dynamic) console.error('Chemin non résolu', ...item)
console.log(web.size, 'contrats Web/PWA,', mobile.length, 'contrats Flutter,', backend.length, 'routes API.')
console.log(shared.length, 'opérations communes vérifiées sur les deux interfaces.')
if (missing.length || dynamic.length || shared.some((key) => !mobile.includes(key) || !web.has(key)))
  process.exitCode = 1

// Une route différente ne signifie pas toujours qu'une action manque. Les
// notifications, par exemple, utilisent le navigateur ou les jetons natifs.
if (process.argv.includes('--report')) {
  const report = (name, endpoints) => {
    console.log('\n' + name + ' (' + endpoints.length + ')')
    for (const path of endpoints.sort()) console.log('  ' + path)
  }
  report(
    'Repérées uniquement côté web/PWA',
    [...web.keys()].filter((key) => !mobile.includes(key)),
  )
  report(
    'Repérées uniquement côté Flutter',
    mobile.filter((key) => !web.has(key)),
  )
  report(
    'Nouvelles opérations communes à examiner',
    mobile.filter((key) => web.has(key) && !shared.includes(key)),
  )
}
