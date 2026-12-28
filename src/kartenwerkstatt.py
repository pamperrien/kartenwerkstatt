#!/usr/bin/python3
"""Kartenwerkstatt: Programmfenster (GTK/WebKit) für den Kartenset-Editor."""
import base64, json, os, re, shutil, sys, time
os.environ.setdefault("WEBKIT_DISABLE_DMABUF_RENDERER", "1")  # vermeidet leere Fenster bei manchen Grafiktreibern
import gi
gi.require_version("Gtk", "3.0"); gi.require_version("WebKit2", "4.1")
from gi.repository import Gio, GLib, Gtk, WebKit2

ORT = "/usr/share/kartenwerkstatt" if os.path.dirname(os.path.realpath(__file__)) == "/usr/bin" else os.path.dirname(os.path.realpath(__file__))
UI = os.path.join(ORT, "ui")
MERK = os.path.join(GLib.get_user_config_dir(), "kartenwerkstatt.json")


def merk_lesen():
    try:
        with open(MERK, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def entwurfsordner():
    d = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS) or os.path.expanduser("~")
    o = os.path.join(d, "Kartenwerkstatt"); os.makedirs(o, exist_ok=True); return o


def schreiben(pfad, daten):
    """Erst Zwischendatei, dann ersetzen: Ein Absturz hinterlässt nie eine halbe Datei."""
    pfad = os.path.realpath(pfad); neu = os.path.join(os.path.dirname(pfad), "." + os.path.basename(pfad) + ".neu")
    with open(neu, "wb") as f:
        f.write(daten); f.flush(); os.fsync(f.fileno())
    os.replace(neu, pfad)


def stempel(pfad): return str(os.stat(pfad).st_mtime_ns)


def versionsordner(pfad): return os.path.join(os.path.dirname(pfad), ".versionen", os.path.basename(pfad)[:-5])


def sichern(pfad, abstand=600, behalten=30):
    """Aktuellen Dateistand als frühere Fassung ablegen, höchstens alle `abstand` Sekunden."""
    if os.path.realpath(os.path.dirname(pfad)) != os.path.realpath(entwurfsordner()): return
    o = versionsordner(pfad); os.makedirs(o, exist_ok=True); alt = sorted(f for f in os.listdir(o) if f.endswith(".json"))
    with open(pfad, "rb") as f: jetzt = f.read()
    if alt:
        letzte = os.path.join(o, alt[-1])
        if time.time() - os.path.getmtime(letzte) < abstand: return
        with open(letzte, "rb") as f:
            if f.read() == jetzt: return
    schreiben(os.path.join(o, time.strftime("%Y-%m-%d_%H-%M-%S") + ".json"), jetzt)
    for f in alt[:max(0, len(alt) + 1 - behalten)]: os.unlink(os.path.join(o, f))


def sauberer_name(name):
    n = re.sub(r'[\x00-\x1f/\\:*?"<>|]+', " ", name or ""); n = re.sub(r"\s+", " ", n).strip().strip(".")[:100].strip()
    if not n: raise ValueError("Bitte einen Namen eingeben.")
    return n


def freier_pfad(name):
    o = entwurfsordner(); p = os.path.join(o, name + ".json"); i = 2
    while os.path.exists(p): p = os.path.join(o, "%s (%d).json" % (name, i)); i += 1
    return p


class Fenster(Gtk.ApplicationWindow):
    def __init__(self, app, datei):
        super().__init__(application=app, title="Kartenwerkstatt")
        self.set_default_size(1400, 860); self.set_icon_name("kartenwerkstatt")
        self.datei = os.path.realpath(datei) if datei else None; self.ohne_antwort = False
        m = WebKit2.UserContentManager(); m.register_script_message_handler("kw"); m.connect("script-message-received::kw", self.nachricht)
        self.web = WebKit2.WebView(user_content_manager=m); s = self.web.get_settings()
        s.set_enable_developer_extras(bool(os.environ.get("KW_DEBUG"))); s.set_enable_write_console_messages_to_stdout(bool(os.environ.get("KW_DEBUG")))
        self.web.connect("context-menu", lambda w, menu, e, hit: not hit.context_is_editable()); self.web.connect("decide-policy", self.richtlinie)
        self.connect("delete-event", self.schliessen); self.add(self.web); self.web.load_uri(GLib.filename_to_uri(os.path.join(UI, "index.html")))
        self.show_all()

    def richtlinie(self, web, entscheidung, art):
        if art == WebKit2.PolicyDecisionType.NAVIGATION_ACTION and not entscheidung.get_navigation_action().get_request().get_uri().startswith("file://" ):
            entscheidung.ignore(); return True
        return False

    def js(self, code): self.web.evaluate_javascript(code, -1, None, None, None, None)

    def schliessen(self, *_):
        """Die Oberfläche speichert zuerst und meldet dann k_ende. Antwortet sie nicht, schließt der zweite Versuch."""
        if self.ohne_antwort: return False
        self.ohne_antwort = True; self.js("kwSchliessen()"); return True

    def k_lebt(self, a): self.ohne_antwort = False

    def nachricht(self, _m, erg):
        a = json.loads(erg.get_js_value().to_string())
        try: ok, wert = True, getattr(self, "k_" + a["cmd"])(a)
        except Exception as e: ok, wert = False, str(e)
        if a["cmd"] != "ende": self.js("kwAntwort(%d,%s,%s)" % (a["id"], json.dumps(ok), json.dumps(wert)))

    def ordner(self): return merk_lesen().get("ordner")

    def merke(self, **neu):
        try:
            os.makedirs(os.path.dirname(MERK), exist_ok=True)
            with open(MERK, "w", encoding="utf-8") as f: json.dump({**merk_lesen(), **neu}, f)
        except OSError: pass

    def dialog(self, titel, aktion, name=None, endung=".json", art="Kartenset"):
        d = Gtk.FileChooserNative.new(titel, self, aktion, None, None); f = Gtk.FileFilter(); f.set_name("%s (*%s)" % (art, endung)); f.add_pattern("*" + endung); d.add_filter(f)
        o = self.ordner()
        if o and os.path.isdir(o): d.set_current_folder(o)
        if name: d.set_current_name(name); d.set_do_overwrite_confirmation(True)
        p = d.get_filename() if d.run() == Gtk.ResponseType.ACCEPT else None; d.destroy()
        if p: self.merke(ordner=os.path.dirname(p))
        if p and name and not p.lower().endswith(endung):
            p += endung
            if os.path.exists(p): raise OSError("Die Datei %s gibt es schon. Bitte einen anderen Namen wählen." % os.path.basename(p))
        return p

    def lies(self, p):
        st = stempel(p)
        with open(p, encoding="utf-8-sig") as f: return {"pfad": p, "text": f.read(), "stempel": st}

    def k_bereit(self, a):
        """Direkt geöffnete Datei liefern. Beim ersten Start die zuletzt bearbeitete Datei als Entwurf übernehmen."""
        m = merk_lesen()
        if not m.get("eingerichtet"):
            alt = m.get("datei")
            if alt and os.path.isfile(alt) and not os.listdir(entwurfsordner()): shutil.copyfile(alt, freier_pfad(os.path.basename(alt).rsplit(".", 1)[0]))
            self.merke(eingerichtet=True)
        if not self.datei: return None
        if os.path.dirname(self.datei) != os.path.realpath(entwurfsordner()): shutil.copyfile(self.datei, self.datei + ".bak")
        return self.k_lesen({"pfad": self.datei})

    def k_zustand(self, a):
        n = a.get("name"); self.set_title((n + " – " if n else "") + "Kartenwerkstatt")

    def k_liste(self, a):
        o = entwurfsordner(); aus = []
        for f in os.listdir(o):
            p = os.path.join(o, f)
            if f.startswith(".") or not f.endswith(".json") or not os.path.isfile(p): continue
            e = {"pfad": p, "name": f[:-5], "zeit": os.path.getmtime(p) * 1000}
            try:
                with open(p, encoding="utf-8-sig") as h: d = json.load(h)
                ks = d["kategorien"]; e["karten"] = sum(len(k.get("karten") or []) for k in ks); e["mini"] = {"gestaltung": d.get("gestaltung"), "kategorien": [{**k, "karten": []} for k in ks]}
            except Exception: e["defekt"] = True
            aus.append(e)
        return {"ordner": o, "entwuerfe": sorted(aus, key=lambda e: -e["zeit"])}

    def k_lesen(self, a):
        try: sichern(a["pfad"], 0)
        except OSError: pass  # eine fehlende Sicherung darf das Öffnen nicht verhindern
        return self.lies(a["pfad"])

    def k_neu(self, a):
        p = freier_pfad(sauberer_name(a["name"])); schreiben(p, a["text"].encode("utf-8")); return p

    def k_schreiben(self, a):
        """Speichern. Hat jemand anderes die Datei geändert oder entfernt, nichts überschreiben."""
        p = a["pfad"]
        if not os.path.exists(p): return {"konflikt": "weg"}
        if a.get("stempel") != stempel(p): return {"konflikt": "geaendert"}
        try: sichern(p)
        except OSError: pass  # eine fehlende Sicherung darf das Speichern nicht verhindern
        schreiben(p, a["text"].encode("utf-8")); return {"stempel": stempel(p)}

    def k_umbenennen(self, a):
        p, n = a["pfad"], sauberer_name(a["name"]); ziel = os.path.join(os.path.dirname(p), n + ".json")
        if ziel == p: return p
        if os.path.exists(ziel): raise OSError("Einen Entwurf mit diesem Namen gibt es schon.")
        alt = versionsordner(p); os.rename(p, ziel)
        if os.path.isdir(alt) and not os.path.exists(versionsordner(ziel)): os.rename(alt, versionsordner(ziel))
        return ziel

    def k_duplizieren(self, a):
        ziel = freier_pfad(os.path.basename(a["pfad"])[:-5] + " Kopie"); shutil.copyfile(a["pfad"], ziel); return ziel

    def k_loeschen(self, a):
        Gio.File.new_for_path(a["pfad"]).trash(None)
        v = versionsordner(a["pfad"])
        if os.path.isdir(v): Gio.File.new_for_path(v).trash(None)

    def k_importieren(self, a):
        p = self.dialog("Kartenset importieren", Gtk.FileChooserAction.OPEN)
        if not p: return None
        with open(p, encoding="utf-8-sig") as f: d = json.load(f)
        if not isinstance(d, dict) or not isinstance(d.get("kategorien"), list): raise ValueError("Die Datei enthält kein Kartenset.")
        ziel = freier_pfad(os.path.basename(p).rsplit(".", 1)[0]); shutil.copyfile(p, ziel); return ziel

    def k_versionen(self, a):
        o = versionsordner(a["pfad"]); return sorted((f[:-5] for f in os.listdir(o) if f.endswith(".json")), reverse=True) if os.path.isdir(o) else []

    def k_wiederherstellen(self, a):
        n = os.path.basename(a["pfad"])[:-5]; v = os.path.basename(a["version"]); t = v.split("_")
        ziel = freier_pfad("%s (Stand %s %s)" % (n, t[0], t[1][:5])); shutil.copyfile(os.path.join(versionsordner(a["pfad"]), v + ".json"), ziel); return ziel

    def k_ordner(self, a): Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(entwurfsordner()), None)

    def k_waehlen(self, a):
        p = self.dialog("Kartentexte wählen", Gtk.FileChooserAction.OPEN); return self.lies(p) if p else None

    def k_exportieren(self, a):
        p = self.dialog("Kartenset als Datei speichern", Gtk.FileChooserAction.SAVE, a["name"])
        if p: schreiben(p, a["text"].encode("utf-8"))
        return p

    def k_pdf(self, a):
        p = self.dialog("PDF speichern", Gtk.FileChooserAction.SAVE, a["name"], ".pdf", "PDF")
        if p: schreiben(p, base64.b64decode(a["daten"]))
        return p

    def k_ende(self, a): self.destroy()


class App(Gtk.Application):
    def __init__(self): super().__init__(application_id="de.kartenwerkstatt.App", flags=Gio.ApplicationFlags.HANDLES_OPEN)
    def do_activate(self):
        if self.get_active_window(): self.get_active_window().present()
        else: Fenster(self, None)
    def do_open(self, dateien, n, hinweis):
        for f in dateien: Fenster(self, f.get_path())


if __name__ == "__main__":
    GLib.set_prgname("kartenwerkstatt"); sys.exit(App().run(sys.argv))
