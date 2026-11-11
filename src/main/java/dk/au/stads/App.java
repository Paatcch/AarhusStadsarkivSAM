package dk.au.stads;

import static spark.Spark.*;

import java.nio.file.Files;
import java.nio.file.Path;

import org.json.JSONObject;


public class App {
    public static void main(String[] args) {
        port(8080);
        staticFiles.externalLocation("client/public");

        get("/", (req, res) -> Files.readString(Path.of("client/index.html")));

        // Den aktuelle bruger. Dummy-data indtil der findes et login.
        // Alle registreringer gemmes lokalt i browseren (localStorage).
        get("/api/user", (req, res) -> {
            res.type("application/json");
            return new JSONObject().put("name", "Christian Jensen Kallensen").toString();
        });
    }
}
