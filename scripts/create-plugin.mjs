// 兼容入口：实际脚手架实现位于 packages/create-extrancm-plugin。
import { runCli } from '../packages/create-extrancm-plugin/index.mjs';
process.exit(runCli(process.argv.slice(2)));
