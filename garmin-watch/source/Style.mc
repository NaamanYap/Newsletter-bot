import Toybox.Graphics;
import Toybox.Lang;

module Style {
    const RED = 0xFF5544;
    const GREY = 0xAAAAAA;

    // The size for a one-line name: FONT_TINY, or the next size down if that is too wide.
    function nameFont(dc as Graphics.Dc, text as String, width as Number) as Graphics.FontDefinition {
        return dc.getTextWidthInPixels(text, Graphics.FONT_TINY) > width ? Graphics.FONT_XTINY : Graphics.FONT_TINY;
    }

    // Text broken into lines that fit the width. With maxLines above 0, anything past that many ends in an ellipsis.
    function wrap(text as String, font as Graphics.FontType, width as Number, maxLines as Number) as String {
        var height = maxLines > 0 ? maxLines * Graphics.getFontHeight(font) : 20000;
        var fitted = Graphics.fitTextToArea(text, font, width, height, maxLines > 0);
        return fitted != null ? fitted : text;
    }
}
