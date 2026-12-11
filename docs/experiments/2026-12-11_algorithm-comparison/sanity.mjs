import path from "node:path"; import { pathToFileURL } from "node:url";
const apiDir = process.argv[2];
const { optimizeTripRoute } = await import(pathToFileURL(path.join(apiDir, "src/modules/trips/trips.optimizer.js")));
const { getDbPool } = await import(pathToFileURL(path.join(apiDir, "src/database/mysql.js")));
const ret = await optimizeTripRoute(900001, 899999);
const [rows] = await getDbPool().query("SELECT p.name FROM trip_stops ts JOIN places p ON p.id=ts.place_id WHERE ts.trip_day_id=899999 ORDER BY ts.stop_order");
console.log(path.basename(path.dirname(path.dirname(apiDir))), ret, rows.map((r) => r.name).join(">")); process.exit(0);
