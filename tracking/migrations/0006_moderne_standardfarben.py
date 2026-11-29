"""Standard-Kategoriefarben auf die neue Palette heben.

Geändert wird nur, wer noch genau die alte Standardfarbe hat; eigene Farben bleiben.
"""

from django.db import migrations

ALT_NEU = {
    "#2a5db0": "#4f46e5",
    "#6b4fa0": "#9333ea",
    "#8a5a00": "#d97706",
    "#2a8a8a": "#0891b2",
    "#1d7a4d": "#059669",
    "#b3402a": "#e11d48",
    "#5c6670": "#64748b",
}


def _ersetzen(apps, zuordnung):
    Kategorie = apps.get_model("tracking", "Kategorie")
    for alt, neu in zuordnung.items():
        Kategorie.objects.filter(farbe__iexact=alt).update(farbe=neu)


def vorwaerts(apps, schema_editor):
    _ersetzen(apps, ALT_NEU)


def rueckwaerts(apps, schema_editor):
    _ersetzen(apps, {neu: alt for alt, neu in ALT_NEU.items()})


class Migration(migrations.Migration):
    dependencies = [("tracking", "0005_experimente_nachgetragen_schlafzeiten")]

    operations = [migrations.RunPython(vorwaerts, rueckwaerts)]
