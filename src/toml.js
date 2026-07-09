function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function formatKey(key) {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
}

function formatPath(pathParts) {
  return pathParts.map(formatKey).join(".");
}

function formatValue(value) {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(formatValue).join(", ")}]`;
  }
  if (value === null || value === undefined) {
    return '""';
  }
  throw new Error(`Unsupported TOML value: ${typeof value}`);
}

function splitEntries(obj) {
  const values = [];
  const tables = [];
  const arrayTables = [];

  for (const [key, value] of Object.entries(obj || {})) {
    if (Array.isArray(value) && value.every(isPlainObject)) {
      arrayTables.push([key, value]);
    } else if (isPlainObject(value)) {
      tables.push([key, value]);
    } else {
      values.push([key, value]);
    }
  }

  return { values, tables, arrayTables };
}

function writeTable(lines, pathParts, obj, includeHeader) {
  const { values, tables, arrayTables } = splitEntries(obj);

  if (includeHeader) {
    if (lines.length > 0 && lines[lines.length - 1] !== "") {
      lines.push("");
    }
    lines.push(`[${formatPath(pathParts)}]`);
  }

  for (const [key, value] of values) {
    lines.push(`${formatKey(key)} = ${formatValue(value)}`);
  }

  for (const [key, items] of arrayTables) {
    for (const item of items) {
      if (lines.length > 0 && lines[lines.length - 1] !== "") {
        lines.push("");
      }
      const childPath = [...pathParts, key];
      lines.push(`[[${formatPath(childPath)}]]`);
      writeTable(lines, childPath, item, false);
    }
  }

  for (const [key, value] of tables) {
    writeTable(lines, [...pathParts, key], value, true);
  }
}

function toToml(obj) {
  const lines = [];
  writeTable(lines, [], obj, false);
  return `${lines.join("\n").trimEnd()}\n`;
}

module.exports = {
  toToml,
};
