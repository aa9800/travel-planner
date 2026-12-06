import "./testEnv.js";

let loadCount = 0;

// Loads a fresh copy of env.js with the given variables (undefined deletes one),
// then restores process.env.
export async function loadEnv(vars) {
  const saved = {};
  for (const [name, value] of Object.entries(vars)) {
    saved[name] = process.env[name];
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }

  try {
    loadCount += 1;
    return (await import(`../../src/config/env.js?load=${loadCount}`)).env;
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}
