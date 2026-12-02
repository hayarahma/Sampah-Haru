import readline from "node:readline";

export function promptText(question) {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stderr,
      terminal: false,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(String(answer).trim());
    });
    rl.on("error", reject);
  });
}

export function promptSecret(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stderr,
        terminal: false,
      });
      rl.question(question, (answer) => {
        rl.close();
        resolve(String(answer));
      });
      rl.on("error", reject);
      return;
    }

    process.stderr.write(question);
    const input = process.stdin;
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    let value = "";

    const cleanup = () => {
      input.removeListener("data", onData);
      input.setRawMode(false);
      input.pause();
    };

    const onData = (char) => {
      if (char === "\r" || char === "\n") {
        cleanup();
        process.stderr.write("\n");
        resolve(value);
      } else if (char === "\u0003") {
        cleanup();
        process.stderr.write("\n");
        reject(new Error("Dibatalkan."));
      } else if (char === "\u007f") {
        value = value.slice(0, -1);
        process.stderr.write("\b \b");
      } else {
        value += char;
        process.stderr.write("*");
      }
    };

    input.on("data", onData);
  });
}
