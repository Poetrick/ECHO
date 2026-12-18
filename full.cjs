const { _electron } = require("playwright-core"),
  fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const root = fs.mkdtempSync(path.resolve("test-"));
let app, p;
async function start() {
  app = await _electron.launch({
    executablePath: path.resolve(
      process.env.PACKAGED || "node_modules/electron/dist/electron.exe",
    ),
    args: [
      process.env.PACKAGED ? "--user-data-dir=" + root : ".",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
    env: { ...process.env, ECHO_TEST: root },
  });
  p = await app.firstWindow();
  p.setDefaultTimeout(14000);
  p.on("pageerror", (e) => console.log("ERR", e));
  p.on("console", (m) => console.log(m.text().slice(0, 240)));
  await p.waitForTimeout(800);
  await p.waitForSelector("main");
  assert.equal(path.dirname((await p.evaluate(()=>window.echo.call("load"))).dir),root); console.log("ready");
}
async function test() {
  await start();
  const button = (n) =>
    p.getByRole("button", { name: n, exact: true }).first().click();
  await app.evaluate(
    ({ dialog }, paths) =>
      (dialog.showOpenDialog = async () => ({ filePaths: paths })),
    ["tone.mp3", "video.mp4"].map((f) => path.resolve(f)),
  );
  await button("Browse files");
  await button("Choose files");
  await p.waitForSelector("article:nth-child(2)");
  console.log("files ok");
  await p.locator("article").first().click();
  await p.locator("article").last().click();
  await p.waitForSelector("article.playing:nth-child(2)");
  assert.equal(await p.locator(".playing").count(), 2);
  await button("Stop all");
  assert.equal(await p.locator(".playing").count(), 0);
  await p.locator("article").last().hover();
  await p.locator("article").last().getByTitle("Edit sound").click();
  await p.locator("input[type=number]").last().fill("1.25");
  await button("Save changes");
  await p.waitForSelector("section", { state: "hidden" });
  console.log(
    await p.evaluate(async () =>
      (await window.echo.call("load")).state.sounds.map((s) => [
        s.name,
        s.duration,
      ]),
    ),
  );
  for (let name of ["Reactions", "Voice chat"]) {
    await button("New soundboard");
    await p.getByPlaceholder("Name").fill(name);
    await button("Save");
  }
  await p.locator(".board").first().hover();
  await button("Move down");
  await button("All Sounds");
  await button("Favorite");
  await app.close();
  await start();
  assert.equal(await p.locator("article").count(), 2);
  console.log(
    "restored",
    await p.locator("article").count(),
    await p.locator(".board").allTextContents(),
  );
  for (let [width, height] of [
    [1280, 720],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(350);
    await p.screenshot({ path: width + ".png" });
  }
  await button("Audio devices & routing");
  await p.locator("section select").nth(0).selectOption({ index: 1 });
  await p.locator("section select").nth(1).selectOption({ index: 2 });
  await p.waitForTimeout(400);
  console.log(
    "outputs selected",
    await p
      .locator("section select")
      .evaluateAll((x) => x.slice(0, 2).map((el) => el.selectedIndex)),
  );
  console.log(
    "devices",
    await p.locator("section select").first().textContent(),
  );
  await button("Dismiss");
  await button("Add Sound");
  await p
    .getByPlaceholder("Paste a public media URL")
    .fill("https://127.0.0.1/example");
  await button("Fetch & preview");
  await p.waitForSelector(".toast");
  console.log(await p.locator(".toast").innerText());
  await button("Dismiss");
  await button("Add Sound");
  await button("Record audio");
  await button("Start recording");
  await p.waitForTimeout(900);
  await button("Pause");
  await button("Resume");
  await button("Stop recording");
  await button("Preview & trim");
  await button("Add to library");
  await p.waitForSelector("article:nth-child(3)");
  console.log("recorded synthetic mic");
  await p.locator("article").last().click({ button: "right" });
  await button("Properties & shortcut");
  await p.getByText("Assign", { exact: true }).click();
  await p.keyboard.press("Control+Shift+F9");
  await button("Save");
  await p.waitForTimeout(180);
  const reg = await app.evaluate(({ globalShortcut }) =>
    globalShortcut.isRegistered("Ctrl+Shift+F9"),
  );
  assert(reg);
  await button("Minimize");
  await p.waitForTimeout(350);
  require("child_process").execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "(New-Object -ComObject WScript.Shell).SendKeys('^+{F9}')",
    ],
    { windowsHide: true },
  );
  await p.waitForTimeout(250);
  assert.equal(await p.locator(".playing").count(), 1);
  console.log(
    "minimized",
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].isMinimized(),
    ),
    "playing",
    await p.locator(".playing").count(),
  );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].restore(),
  );
  await button("Stop all");
  const s = (await p.evaluate(() => window.echo.call("load"))).state.sounds.at(
    -1,
  );
  for (let format of ["mp3", "wav", "ogg"]) {
    let file = path.join(root, "out." + format);
    await app.evaluate(
      ({ dialog }, file) =>
        (dialog.showSaveDialog = async () => ({ filePath: file })),
      file,
    );
    await p.evaluate((a) => window.echo.call("convert", a), {
      edit: s.original,
      fx: {
        ...s.fx,
        speed: 1.5,
        pitch: 3,
        reverse: true,
        fadeIn: 0.1,
        fadeOut: 0.15,
      },
      export: format,
    });
    assert(fs.statSync(file).size > 500);
  }
  console.log("export passed");
  await app.evaluate(
    ({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ filePath: file });
      dialog.showOpenDialog = async () => ({ filePaths: [file] });
    },
    path.join(root, "library.echo"),
  );
  await p.evaluate(() => window.echo.call("archive", {}));
  assert.equal(
    await p.evaluate(
      async () =>
        (await window.echo.call("archive", { restore: true })).sounds.length,
    ),
    3,
  );
  console.log("backup read passed");
  await button("Add Sound");
  await p
    .getByPlaceholder("Paste a public media URL")
    .fill("https://example.com/no-audio.mp3");
  await button("Fetch & preview");
  await p.waitForTimeout(600);
  await button("Cancel");
  await p.waitForSelector("progress", { state: "hidden" });
  console.log("cancel", await p.locator(".toast").textContent());
  await button("Dismiss");
  await p.evaluate(async () => {
    let a = (await window.echo.call("load")).state;
    let t = a.sounds[0];
    a.sounds = Array.from({ length: 1200 }, (_, i) => ({
      ...t,
      id: "sample" + i,
      name: "Clip " + i,
      keys: {},
    }));
    await window.echo.call("save", a);
  });
  await p.reload();
  await p.waitForSelector("article", { timeout: 20000 });
  let then = Date.now();
  await p.getByPlaceholder("Search sounds").fill("Clip 1199");
  await p.waitForSelector("article:nth-child(2)", {
    state: "detached",
    timeout: 20000,
  });
  assert.equal(await p.locator("article strong").innerText(), "Clip 1199");
  console.log("search", Date.now() - then, await p.locator("article").count());
}
test()
  .catch(async (e) => {
    console.log(
      e,
      await p
        ?.locator("body")
        .innerText({ timeout: 1000 })
        .catch(() => ""),
    );
    process.exitCode = 1;
  })
  .finally(() => app?.close());

