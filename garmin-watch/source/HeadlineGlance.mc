import Toybox.Application.Storage;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// The preview in the watch's glance list: the top headline of the edition last opened. It reads what the app saved and
// never goes online itself, as a glance has only 64 KB to work with.
(:glance)
class HeadlineGlance extends WatchUi.GlanceView {

    function initialize() {
        GlanceView.initialize();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var title = "Wire Room";
        var headline = "Open for the latest edition";
        var edition = Storage.getValue("edition") as Dictionary?;
        if (edition != null) {
            title = (edition["ed"] as String) + " edition";
            headline = edition["top"] as String;
        }

        var font = Graphics.FONT_GLANCE;
        var line = dc.getFontHeight(font);
        // Two lines of headline where the glance is tall enough.
        var lines = dc.getHeight() >= 3 * line ? 2 : 1;
        var fitted = Graphics.fitTextToArea(headline, font, dc.getWidth(), lines * line, true);
        if (fitted == null) {
            fitted = headline;
        }
        var top = (dc.getHeight() - line - dc.getTextDimensions(fitted, font)[1]) / 2;

        dc.setColor(0xFF5544, Graphics.COLOR_TRANSPARENT);
        dc.drawText(0, top, font, title, Graphics.TEXT_JUSTIFY_LEFT);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(0, top + line, font, fitted, Graphics.TEXT_JUSTIFY_LEFT);
    }
}
