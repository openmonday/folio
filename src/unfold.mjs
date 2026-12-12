#!/usr/bin/env node
/* Open a Markdown file or folder in the live page, and manage the servers
 * started by earlier invocations. The viewer is read-only: edit the source
 * files and the page follows. */
import { parseArgv, routeArgv, validateOptions } from "./cli/args.mjs";
import { BRAND } from "./brand.mjs";
import { printHelp, runHelp } from "./cli/help.mjs";
import { runOpen } from "./cli/open.mjs";
import { runKill, runList } from "./cli/servers.mjs";

async function main() {
  const { options, positionals } = parseArgv(process.argv.slice(2));
  const route = routeArgv(positionals);

  if (options.help) {
    printHelp(route.explicit ? route.command : null);
    return;
  }
  validateOptions(route.command, options);
  switch (route.command) {
    case "help": return runHelp(route.args);
    case "list": return runList(options);
    case "kill": return runKill(options, route.args);
    default: return runOpen(options, route.args);
  }
}

main().catch((err) => {
  process.stderr.write(`${BRAND.name}: ${String(err?.message || err)}\n`);
  process.exit(1);
});
