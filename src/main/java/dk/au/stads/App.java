package dk.au.stads;

import static spark.Spark.*;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;

import org.json.JSONArray;
import org.json.JSONObject;


public class App {
    // Entiteter oprettet under "Opret entitet". De gemmes på serveren, så de er
    // tilgængelige på tværs af brugere og i hele systemet.
    private static final Path ENTITIES_FILE = Path.of(
            System.getenv().getOrDefault("STADS_DATA_DIR", System.getProperty("java.io.tmpdir")),
            "stads-entiteter.json");
    private static final Object LOCK = new Object();
    private static JSONArray entities = loadEntities();

    public static void main(String[] args) {
        port(8080);
        staticFiles.externalLocation("client/public");

        get("/", (req, res) -> Files.readString(Path.of("client/index.html")));

        // Den aktuelle bruger. Dummy-data indtil der findes et login.
        // Registreringerne gemmes lokalt i browseren (localStorage).
        get("/api/user", (req, res) -> {
            res.type("application/json; charset=utf-8");
            return new JSONObject().put("name", "Christian Jensen Kallensen").toString();
        });

        get("/api/entities", (req, res) -> {
            res.type("application/json; charset=utf-8");
            synchronized (LOCK) {
                return entities.toString();
            }
        });

        // Opret en entitet: { type, name, aliases: [..], createdBy }
        post("/api/entities", (req, res) -> {
            res.type("application/json; charset=utf-8");
            JSONObject in;
            try {
                in = new JSONObject(new String(req.bodyAsBytes(), StandardCharsets.UTF_8));
            } catch (Exception e) {
                res.status(400);
                return new JSONObject().put("error", "Ugyldig forespørgsel").toString();
            }
            String type = in.optString("type", "").trim();
            String name = in.optString("name", "").trim();
            if (type.isEmpty() || name.isEmpty()) {
                res.status(400);
                return new JSONObject().put("error", "Type og navn skal udfyldes").toString();
            }
            JSONArray aliases = new JSONArray();
            JSONArray rawAliases = in.optJSONArray("aliases");
            if (rawAliases != null) {
                for (int i = 0; i < rawAliases.length(); i++) {
                    String a = rawAliases.optString(i, "").trim();
                    if (!a.isEmpty()) aliases.put(a);
                }
            }
            synchronized (LOCK) {
                for (int i = 0; i < entities.length(); i++) {
                    JSONObject e = entities.getJSONObject(i);
                    if (e.optString("type").equals(type) && fold(e.optString("name")).equals(fold(name))) {
                        res.status(409);
                        return new JSONObject().put("error", "Entiteten findes allerede").toString();
                    }
                }
                JSONObject entity = new JSONObject()
                        .put("id", "e" + (entities.length() + 1) + "-" + Long.toString(System.currentTimeMillis(), 36))
                        .put("type", type)
                        .put("name", name)
                        .put("aliases", aliases)
                        .put("createdBy", in.optString("createdBy", ""))
                        .put("created", in.optString("created", ""));
                entities.put(entity);
                saveEntities();
                res.status(201);
                return entity.toString();
            }
        });
    }

    private static String fold(String s) {
        return s.trim().toLowerCase(Locale.forLanguageTag("da"));
    }

    private static JSONArray loadEntities() {
        try {
            if (Files.exists(ENTITIES_FILE)) return new JSONArray(Files.readString(ENTITIES_FILE, StandardCharsets.UTF_8));
        } catch (Exception e) {
            System.err.println("Kunne ikke læse " + ENTITIES_FILE + ": " + e.getMessage());
        }
        return new JSONArray();
    }

    private static void saveEntities() {
        try {
            Files.writeString(ENTITIES_FILE, entities.toString(2), StandardCharsets.UTF_8);
        } catch (Exception e) {
            // Kan filen ikke skrives, lever entiteterne i hukommelsen, så længe serveren kører
            System.err.println("Kunne ikke gemme " + ENTITIES_FILE + ": " + e.getMessage());
        }
    }
}
