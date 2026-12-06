/// <reference path="./.config/sa.d.ts" />
// Stat Editor | GTA San Andreas Definitive Edition (Steam) | CLEO Redux
// Requires ImGuiRedux. F8 opens Stat Editor; F5 opens Gameplay Cheats.

import { ImGuiCol, ImGuiStyleVar, StatId } from "./.config/enums";

const VK_F8 = 119;
const VK_F5 = 116;
const player = new Player(0);

const SKILL_IDS = new Set([21, 22, 23, 24, 25, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 160, 223, 225, 229, 230]);
const ALL_STATS = Object.entries(StatId)
  .filter(([name, id]) => typeof id === "number" && !name.startsWith("NotUsed"))
  .map(([name, id]) => ({
    id,
    name: name.replace(/([a-z0-9])([A-Z])/g, "$1 $2"),
    isFloat: id <= 55,
    min: 0,
    max: SKILL_IDS.has(id) ? 1000 : (id <= 55 ? 1000000000 : 2147483647)
  }))
  .sort((a, b) => a.id - b.id);

let open = false;
let cheatsOpen = false;
let previousOpenKey = false;
let previousCheatsKey = false;
let statSearch = "";
let editingStat = null;
let statText = "";
let capturedControlState = true;
let controlsSuppressed = false;
let godMode = false;
let infiniteAmmo = false;
let neverTired = false;
let neverWanted = false;

const statCurrent = {};

function statGet(stat) {
  try { return stat.isFloat ? Stat.GetFloat(stat.id) : Stat.GetInt(stat.id); }
  catch (e) { return 0; }
}

function statSet(stat, value) {
  const numeric = Math.max(stat.min, Math.min(stat.max, Number(value)));
  if (!Number.isFinite(numeric)) return false;
  try {
    if (stat.isFloat) Stat.SetFloat(stat.id, numeric);
    else Stat.SetInt(stat.id, Math.round(numeric));
    statCurrent[stat.id] = numeric;
    return true;
  } catch (e) {
    log("Stat Editor: failed to set " + stat.name + ": " + e);
    return false;
  }
}

function formatNumber(value) {
  return Number.isFinite(Number(value)) ? String(Number(value)) : "0";
}

function setGreenStyle() {
  // ImGuiRedux PushStyleColor channels use 0–255 values.
  ImGui.PushStyleColor(ImGuiCol.Text, 244, 250, 244, 255);
  ImGui.PushStyleColor(ImGuiCol.TextDisabled, 156, 180, 160, 255);
  ImGui.PushStyleColor(ImGuiCol.WindowBg, 14, 27, 18, 248);
  ImGui.PushStyleColor(ImGuiCol.TitleBg, 19, 61, 34, 255);
  ImGui.PushStyleColor(ImGuiCol.TitleBgActive, 31, 105, 53, 255);
  ImGui.PushStyleColor(ImGuiCol.Border, 67, 158, 87, 255);
  ImGui.PushStyleColor(ImGuiCol.FrameBg, 23, 50, 32, 255);
  ImGui.PushStyleColor(ImGuiCol.FrameBgHovered, 35, 91, 49, 255);
  ImGui.PushStyleColor(ImGuiCol.FrameBgActive, 41, 120, 61, 255);
  ImGui.PushStyleColor(ImGuiCol.CheckMark, 128, 232, 143, 255);
  ImGui.PushStyleColor(ImGuiCol.Button, 28, 103, 52, 255);
  ImGui.PushStyleColor(ImGuiCol.ButtonHovered, 45, 152, 75, 255);
  ImGui.PushStyleColor(ImGuiCol.ButtonActive, 57, 188, 92, 255);
  ImGui.PushStyleColor(ImGuiCol.ChildBg, 18, 35, 23, 255);
  ImGui.PushStyleVar(ImGuiStyleVar.FrameBorderSize, 1.0);
  ImGui.PushStyleVar(ImGuiStyleVar.FrameRounding, 4.0);
}

function drawStatEditor(stat) {
  const current = statCurrent[stat.id] === undefined ? statGet(stat) : statCurrent[stat.id];
  ImGui.Text("Editing: " + stat.name + " (ID " + stat.id + ")");
  ImGui.Text("Current value: " + formatNumber(current));
  ImGui.Text("Allowed range: " + stat.min + " to " + stat.max);
  statText = ImGui.InputText("New value", statText);
  ImGui.TextDisabled("Enter a number, then click Apply.");
  if (ImGui.Button("Apply", 100.0, 30.0)) {
    if (statSet(stat, statText)) editingStat = null;
  }
  ImGui.SameLine();
  if (ImGui.Button("Back to stats", 130.0, 30.0)) editingStat = null;
}

function drawRecoverOptions() {
  if (editingStat !== null) {
    drawStatEditor(editingStat);
    return;
  }
  statSearch = ImGui.InputText("Search stats", statSearch);
  ImGui.TextDisabled("Select a stat to edit. Its current value and allowed range appear in the editor.");
  ImGui.BeginChild("StatEditorAllStats");
  for (let i = 0; i < ALL_STATS.length; i++) {
    const stat = ALL_STATS[i];
    if (statSearch && !stat.name.toLowerCase().includes(statSearch.toLowerCase())) continue;
    if (ImGui.Button(stat.name + "     " + formatNumber(statGet(stat)) + "##stat" + stat.id, 560.0, 36.0)) {
      editingStat = stat;
      statText = formatNumber(statGet(stat));
    }
  }
  ImGui.EndChild();
}

function syncMenuControls() {
  const anyMenuOpen = open || cheatsOpen;
  if (anyMenuOpen && !controlsSuppressed) {
    capturedControlState = player.isControlOn();
    player.setControl(false);
    controlsSuppressed = true;
  } else if (!anyMenuOpen && controlsSuppressed) {
    player.setControl(capturedControlState);
    controlsSuppressed = false;
  }
}

function applyGameplayCheats() {
  if (!player.isPlaying()) return;
  const ped = player.getChar();
  if (!Char.DoesExist(ped)) return;
  ped.setProofs(godMode, godMode, godMode, godMode, godMode);
  player.setNeverGetsTired(neverTired);
  if (infiniteAmmo) {
    const weapon = ped.getCurrentWeapon();
    if (weapon !== 0) ped.setAmmo(weapon, 99999);
  }
  if (neverWanted) player.clearWantedLevel();
}

function drawGameplayCheats() {
  ImGui.SetNextWindowSize(520.0, 500.0, 2);
  cheatsOpen = ImGui.Begin("Gameplay Cheats", cheatsOpen, 0, 0, 0, 0);
  if (cheatsOpen) {
    ImGui.TextDisabled("Toggle cheats or use a one-time action.");
    godMode = ImGui.Checkbox("God Mode", godMode);
    infiniteAmmo = ImGui.Checkbox("Infinite Ammo", infiniteAmmo);
    neverTired = ImGui.Checkbox("Infinite Sprint", neverTired);
    neverWanted = ImGui.Checkbox("Never Wanted", neverWanted);
    ImGui.Separator();
    ImGui.Text("Cash");
    ImGui.Text("Current: $" + player.storeScore());
    if (ImGui.Button("+$1,000", 140.0, 38.0)) player.addScore(1000);
    ImGui.SameLine();
    if (ImGui.Button("+$10,000", 140.0, 38.0)) player.addScore(10000);
    ImGui.SameLine();
    if (ImGui.Button("+$100,000", 140.0, 38.0)) player.addScore(100000);
    ImGui.Separator();
    if (ImGui.Button("Restore Health + Armor", 220.0, 38.0)) {
      const ped = player.getChar();
      if (Char.DoesExist(ped)) {
        ped.setHealth(100);
        ped.addArmor(100);
      }
    }
    ImGui.SameLine();
    if (ImGui.Button("Clear Wanted Level", 200.0, 38.0)) player.clearWantedLevel();
    if (ImGui.Button("Repair Current Vehicle", 220.0, 38.0)) {
      const ped = player.getChar();
      if (Char.DoesExist(ped)) {
        const car = ped.getCarIsUsing();
        if (Car.DoesExist(car)) car.fix();
      }
    }
    if (ImGui.Button("Add 1 Wanted Star", 220.0, 38.0)) player.alterWantedLevel(1);
  }
  ImGui.End();
}

while (true) {
  wait(0);
  const openingKeyDown = Pad.IsKeyPressed(VK_F8);
  if (openingKeyDown && !previousOpenKey) {
    open = !open;
  }
  previousOpenKey = openingKeyDown;
  const cheatsKeyDown = Pad.IsKeyPressed(VK_F5);
  if (cheatsKeyDown && !previousCheatsKey) cheatsOpen = !cheatsOpen;
  previousCheatsKey = cheatsKeyDown;
  syncMenuControls();
  applyGameplayCheats();

  ImGui.BeginFrame("STAT_EDITOR_SA_DE");
  ImGui.SetCursorVisible(open || cheatsOpen);
  if (open || cheatsOpen) {
    setGreenStyle();
    if (open) {
      ImGui.SetNextWindowSize(640.0, 720.0, 2);
      open = ImGui.Begin("Stat Editor##StatEditorV2", open, 0, 0, 0, 0);
      if (open) {
        ImGui.TextColored("Made by Counterfeit Context https://github.com/counterfeitcontext", 0.74, 0.86, 0.74, 1.0);
        ImGui.Separator();
        drawRecoverOptions();
      }
      ImGui.End();
    }
    if (cheatsOpen) drawGameplayCheats();
    ImGui.PopStyleColor(14);
    ImGui.PopStyleVar(2);
    syncMenuControls();
  }
  ImGui.EndFrame();
}
