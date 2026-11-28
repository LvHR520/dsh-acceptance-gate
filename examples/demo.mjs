/**
 * examples/demo.mjs —— 不用 DSH 宿主也能验证这个插件在干什么。
 *
 * 做法：造一个临时工作区 + 一个会失败的验收脚本，然后用假的 ctx 调一次
 * `tools/pre-execute` 钩子，把真实的判定结果打出来。判定的就是 index.js 里那段逻辑。
 *
 * 运行：node examples/demo.mjs
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ws = mkdtempSync(path.join(tmpdir(), 'gate-demo-'))
mkdirSync(path.join(ws, 'tools'), { recursive: true })

// 插件在模块加载时读环境变量，所以必须先设置再 import
process.env.DSH_GATE_WORKSPACE = ws

const testPs1 = path.join(ws, 'tools', 'test.ps1')
// 必须带 BOM：Windows PowerShell 5.1 读无 BOM 的 UTF-8 会按本地代码页解析，中文会乱
const writeTest = (fail) =>
  writeFileSync(
    testPs1,
    '\uFEFF' +
      (fail
        ? "Write-Output 'GATE-FAIL 缺附件A 报告里没有附录'\nexit 1\n"
        : "Write-Output 'all checks passed'\nexit 0\n"),
    'utf8',
  )

const { apply } = await import(pathToFileURL(path.join(import.meta.dirname, '..', 'index.js')).href)

const handlers = {}
const ctx = {
  effect: (fn) => fn(),
  on: (name, h) => {
    handlers[name] = h
    return () => {}
  },
}
apply(ctx)

const deliver = () =>
  handlers['tools/pre-execute'](
    { name: 'present', arguments: { files: [{ path: '交付/报告.docx' }] } },
    async () => ({ kind: 'next' }),
  )

console.log('fake host -> tools/pre-execute (present 一个工作区内的文件)')
console.log('')

writeTest(true)
const r1 = await deliver()
console.log('[1] tools/test.ps1 退出码 1')
console.log(`    result: ${r1?.kind ?? 'next'}`)
console.log(`    reason: ${r1?.reason ?? '(放行)'}`)
console.log('')

writeTest(false)
const r2 = await deliver()
console.log('[2] tools/test.ps1 退出码 0')
console.log(`    result: ${r2?.kind ?? 'next'}`)

rmSync(ws, { recursive: true, force: true })