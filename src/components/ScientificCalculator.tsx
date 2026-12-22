import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Calculator, Check, Copy, Delete, History, Trash2 } from "lucide-react";

const HISTORY_STORAGE_KEY = "studyflow_calc_history_v1";

interface CalcHistoryItem {
  id: string;
  expression: string;
  result: string;
}

type UnitCategory = "Length" | "Mass" | "Temperature" | "Time" | "Data";

const UNIT_FACTORS: Record<Exclude<UnitCategory, "Temperature">, Record<string, number>> = {
  Length: {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
    inch: 0.0254,
    ft: 0.3048,
    mi: 1609.344,
  },
  Mass: {
    mg: 0.000001,
    g: 0.001,
    kg: 1,
    lb: 0.45359237,
    oz: 0.0283495,
  },
  Time: {
    sec: 1,
    min: 60,
    hr: 3600,
    day: 86400,
  },
  Data: {
    B: 1,
    KB: 1024,
    MB: 1024 ** 2,
    GB: 1024 ** 3,
    TB: 1024 ** 4,
  },
};

function convertUnits(value: number, category: UnitCategory, from: string, to: string): number {
  if (!Number.isFinite(value)) return NaN;
  if (category === "Temperature") {
    let celsius = value;
    if (from === "F") celsius = ((value - 32) * 5) / 9;
    else if (from === "K") celsius = value - 273.15;
    if (to === "C") return celsius;
    if (to === "F") return (celsius * 9) / 5 + 32;
    return celsius + 273.15;
  }
  const factors = UNIT_FACTORS[category];
  const base = value * (factors[from] ?? 1);
  return base / (factors[to] ?? 1);
}

// Safe recursive-descent math parser (no eval)
function evaluateMathExpression(raw: string, useDegrees: boolean): number {
  const input = raw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\s+/g, "");
  if (!input) throw new Error("Empty expression");

  let pos = 0;

  function peek(): string {
    return input[pos] ?? "";
  }

  function consume(expected?: string): string {
    const ch = input[pos] ?? "";
    if (expected && ch !== expected) {
      throw new Error(`Expected ${expected}`);
    }
    pos += 1;
    return ch;
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = consume();
      const right = parsePower();
      if (op === "*") left *= right;
      else if (op === "/") left /= right;
      else left %= right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === "^") {
      consume("^");
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === "+") {
      consume("+");
      return parseUnary();
    }
    if (peek() === "-") {
      consume("-");
      return -parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek() === "!") {
      consume("!");
      if (val < 0 || val > 170 || !Number.isInteger(val)) {
        throw new Error("Invalid factorial");
      }
      let fact = 1;
      for (let i = 2; i <= val; i += 1) fact *= i;
      val = fact;
    }
    return val;
  }

  function parsePrimary(): number {
    if (peek() === "(") {
      consume("(");
      const val = parseExpression();
      consume(")");
      return val;
    }

    if (/[a-zA-Zπ]/.test(peek())) {
      let ident = "";
      while (/[a-zA-Zπ0-9]/.test(peek())) {
        ident += consume();
      }
      if (ident === "π" || ident === "pi") return Math.PI;
      if (ident === "e") return Math.E;

      consume("(");
      const arg = parseExpression();
      consume(")");
      const angle = useDegrees ? (arg * Math.PI) / 180 : arg;
      switch (ident) {
        case "sin":
          return Math.sin(angle);
        case "cos":
          return Math.cos(angle);
        case "tan":
          return Math.tan(angle);
        case "asin":
          return useDegrees ? (Math.asin(arg) * 180) / Math.PI : Math.asin(arg);
        case "acos":
          return useDegrees ? (Math.acos(arg) * 180) / Math.PI : Math.acos(arg);
        case "atan":
          return useDegrees ? (Math.atan(arg) * 180) / Math.PI : Math.atan(arg);
        case "sqrt":
          return Math.sqrt(arg);
        case "log":
          return Math.log10(arg);
        case "ln":
          return Math.log(arg);
        case "abs":
          return Math.abs(arg);
        default:
          throw new Error(`Unknown function ${ident}`);
      }
    }

    const start = pos;
    while (/[0-9.]/.test(peek())) {
      consume();
    }
    if (pos === start) {
      throw new Error("Unexpected token");
    }
    const num = Number(input.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error("Invalid number");
    return num;
  }

  const value = parseExpression();
  if (pos < input.length) {
    throw new Error("Trailing characters");
  }
  if (!Number.isFinite(value)) {
    throw new Error("Math error");
  }
  return value;
}

function formatResult(num: number): string {
  const rounded = Math.abs(num) < 1e-12 ? 0 : Number(num.toPrecision(12));
  return String(rounded);
}

export default function ScientificCalculator() {
  const [activeTab, setActiveTab] = useState<"calc" | "units">("calc");
  const [expression, setExpression] = useState("");
  const [displayResult, setDisplayResult] = useState("0");
  const [calcError, setCalcError] = useState("");
  const [useDegrees, setUseDegrees] = useState(true);
  const [history, setHistory] = useState<CalcHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CalcHistoryItem[];
        return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Unit Converter State
  const [unitCat, setUnitCat] = useState<UnitCategory>("Length");
  const [unitValue, setUnitValue] = useState("1");
  const [fromUnit, setFromUnit] = useState("km");
  const [toUnit, setToUnit] = useState("m");
  const [copiedUnit, setCopiedUnit] = useState(false);

  const unitList = useMemo(() => {
    if (unitCat === "Temperature") return ["C", "F", "K"];
    return Object.keys(UNIT_FACTORS[unitCat]);
  }, [unitCat]);

  useEffect(() => {
    if (!unitList.includes(fromUnit)) setFromUnit(unitList[0]);
    if (!unitList.includes(toUnit)) setToUnit(unitList[1] ?? unitList[0]);
  }, [unitList, fromUnit, toUnit]);

  const convertedValue = useMemo(() => {
    const n = Number(unitValue);
    if (!unitValue.trim() || !Number.isFinite(n)) return "";
    const res = convertUnits(n, unitCat, fromUnit, toUnit);
    return Number.isFinite(res) ? formatResult(res) : "";
  }, [unitValue, unitCat, fromUnit, toUnit]);

  function saveHistory(next: CalcHistoryItem[]) {
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function appendToken(token: string) {
    setCalcError("");
    setExpression((prev) => prev + token);
  }

  function handleClear() {
    setExpression("");
    setDisplayResult("0");
    setCalcError("");
  }

  function handleBackspace() {
    setCalcError("");
    setExpression((prev) => prev.slice(0, -1));
  }

  function handleEvaluate() {
    if (!expression.trim()) return;
    try {
      const value = evaluateMathExpression(expression, useDegrees);
      const formatted = formatResult(value);
      setDisplayResult(formatted);
      setCalcError("");
      const next = [
        { id: `h-${Date.now()}`, expression, result: formatted },
        ...history,
      ].slice(0, 20);
      saveHistory(next);
    } catch {
      setCalcError("Check parentheses or syntax");
    }
  }

  const keyButtons: Array<{ label: string; token?: string; action?: () => void; accent?: boolean }> = [
    { label: "sin", token: "sin(" },
    { label: "cos", token: "cos(" },
    { label: "tan", token: "tan(" },
    { label: "log", token: "log(" },
    { label: "ln", token: "ln(" },
    { label: "√", token: "sqrt(" },
    { label: "(", token: "(" },
    { label: ")", token: ")" },
    { label: "xʸ", token: "^" },
    { label: "n!", token: "!" },
    { label: "7", token: "7" },
    { label: "8", token: "8" },
    { label: "9", token: "9" },
    { label: "÷", token: "÷" },
    { label: "AC", action: handleClear },
    { label: "4", token: "4" },
    { label: "5", token: "5" },
    { label: "6", token: "6" },
    { label: "×", token: "×" },
    { label: "π", token: "π" },
    { label: "1", token: "1" },
    { label: "2", token: "2" },
    { label: "3", token: "3" },
    { label: "−", token: "-" },
    { label: "e", token: "e" },
    { label: "0", token: "0" },
    { label: ".", token: "." },
    { label: "%", token: "%" },
    { label: "+", token: "+" },
    { label: "=", action: handleEvaluate, accent: true },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl bg-[#DCEBE2]/75 p-1 dark:bg-[#171C1B]">
          <button
            type="button"
            onClick={() => setActiveTab("calc")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              activeTab === "calc"
                ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            Scientific Calculator
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("units")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              activeTab === "units"
                ? "bg-white text-[#16866A] shadow-xs dark:bg-[#344B40] dark:text-[#42C99A]"
                : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
            }`}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Unit Converter
          </button>
        </div>

        {activeTab === "calc" && (
          <div className="inline-flex rounded-xl border border-[#DCEBE2] bg-white p-1 dark:border-[#344B40] dark:bg-[#222A28]">
            <button
              type="button"
              onClick={() => setUseDegrees(true)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                useDegrees
                  ? "bg-[#16866A] text-white dark:bg-[#42C99A] dark:text-[#171C1B]"
                  : "text-[#5D6B67] dark:text-[#9DB0AA]"
              }`}
            >
              DEG
            </button>
            <button
              type="button"
              onClick={() => setUseDegrees(false)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                !useDegrees
                  ? "bg-[#16866A] text-white dark:bg-[#42C99A] dark:text-[#171C1B]"
                  : "text-[#5D6B67] dark:text-[#9DB0AA]"
              }`}
            >
              RAD
            </button>
          </div>
        )}
      </div>

      {activeTab === "calc" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="frosted-panel rounded-3xl p-6 lg:col-span-8">
            {/* Display */}
            <div className="mb-4 rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-4 dark:border-[#344B40] dark:bg-[#171C1B]">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={expression}
                  onChange={(e) => {
                    setCalcError("");
                    setExpression(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleEvaluate();
                    }
                  }}
                  placeholder="Type expression (e.g. sin(30) + sqrt(144))..."
                  aria-label="Calculator expression"
                  className="w-full bg-transparent font-mono text-sm text-[#5D6B67] placeholder:text-[#8E9B97] focus:outline-none dark:text-[#9DB0AA]"
                />
                <button
                  type="button"
                  onClick={handleBackspace}
                  aria-label="Backspace"
                  className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#DCEBE2]/70 dark:text-[#9DB0AA] dark:hover:bg-[#344B40]"
                >
                  <Delete className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {calcError}
                </span>
                <p className="truncate font-mono text-3xl font-bold text-[#252B2A] tabular-nums dark:text-[#42C99A]">
                  {displayResult}
                </p>
              </div>
            </div>

            {/* Keypad */}
            <div className="grid grid-cols-5 gap-2">
              {keyButtons.map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => (btn.action ? btn.action() : appendToken(btn.token || ""))}
                  className={`flex h-12 items-center justify-center rounded-xl text-sm font-semibold transition-all active:scale-95 ${
                    btn.accent
                      ? "bg-[#16866A] text-white shadow-sm hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#5AD8AB]"
                      : "border border-[#DCEBE2] bg-white text-[#252B2A] hover:border-[#16866A]/60 hover:bg-[#F7F8F5] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#F1F4F2] dark:hover:border-[#42C99A]/60 dark:hover:bg-[#344B40]/60"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* Calculation Tape */}
          <div className="frosted-panel flex flex-col justify-between rounded-3xl p-6 lg:col-span-4">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                  <History className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
                  Recent Tape
                </h2>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => saveHistory([])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5D6B67] hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#DCEBE2] bg-[#F7F8F5] py-8 text-center text-xs text-[#5D6B67] dark:border-[#344B40] dark:bg-[#171C1B]/60 dark:text-[#9DB0AA]">
                  Calculations you evaluate appear here for quick reuse.
                </p>
              ) : (
                <ul className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {history.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setExpression(item.result);
                          setDisplayResult(item.result);
                        }}
                        className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-left transition-colors hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A]"
                      >
                        <p className="truncate font-mono text-[11px] text-[#5D6B67] dark:text-[#9DB0AA]">
                          {item.expression}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-[#16866A] tabular-nums dark:text-[#42C99A]">
                          = {item.result}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="frosted-panel rounded-3xl p-6">
          <div className="mb-5 flex flex-wrap gap-1.5">
            {(["Length", "Mass", "Temperature", "Time", "Data"] as UnitCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setUnitCat(cat)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  unitCat === cat
                    ? "bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]"
                    : "text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
            <div className="md:col-span-5 space-y-2">
              <label className="block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                Input Value
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  value={unitValue}
                  onChange={(e) => setUnitValue(e.target.value)}
                  className="flex-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 font-mono text-sm text-[#252B2A] tabular-nums focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                />
                <select
                  value={fromUnit}
                  onChange={(e) => setFromUnit(e.target.value)}
                  className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm font-semibold text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                >
                  {unitList.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-center md:col-span-2">
              <button
                type="button"
                onClick={() => {
                  const prevFrom = fromUnit;
                  setFromUnit(toUnit);
                  setToUnit(prevFrom);
                }}
                aria-label="Swap units"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCEBE2] bg-white text-[#16866A] hover:bg-[#DCEBE2]/50 dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#42C99A]"
              >
                <ArrowRightLeft className="h-4 w-4" />
              </button>
            </div>

            <div className="md:col-span-5 space-y-2">
              <label className="block text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
                Converted Output
              </label>
              <div className="flex gap-2">
                <div className="flex flex-1 items-center justify-between rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 font-mono text-sm font-bold text-[#16866A] tabular-nums dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#42C99A]">
                  <span>{convertedValue || "—"}</span>
                  {convertedValue && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(convertedValue);
                        setCopiedUnit(true);
                        window.setTimeout(() => setCopiedUnit(false), 1400);
                      }}
                      aria-label="Copy converted value"
                      className="rounded p-1 hover:bg-[#DCEBE2]/60 dark:hover:bg-[#344B40]"
                    >
                      {copiedUnit ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
                <select
                  value={toUnit}
                  onChange={(e) => setToUnit(e.target.value)}
                  className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2.5 text-sm font-semibold text-[#252B2A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
                >
                  {unitList.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
