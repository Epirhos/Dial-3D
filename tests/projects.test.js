// Règles d'enregistrement des projets, écrites en Python : voir tests/projects_test.py.
import { execFile } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

test("les projets s'enregistrent sans écraser ni sortir du dossier", () => promisify(execFile)("python", ["-X", "utf8", join(import.meta.dirname, "projects_test.py")]));
