import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// One story: its headline and quick hit straight away, then the full text once it arrives.
class StoryView extends WatchUi.View {

    private var _headline as String;
    private var _hit as String;
    private var _editionId as String;
    private var _place as String;
    private var _asked as Boolean = false;
    private var _body as String?;
    private var _error as String?;

    // The wrapped text with where each part starts, worked out once per change rather than on every redraw.
    private var _parts as Array<Array>?;
    private var _textHeight as Number = 0;
    private var _screen as Number = 0;
    private var _scroll as Number = 0;

    function initialize(headline as String, hit as String, editionId as String, place as String) {
        View.initialize();
        _headline = headline;
        _hit = hit;
        _editionId = editionId;
        _place = place;
    }

    function onShow() as Void {
        if (!_asked) {
            fetch();
        }
    }

    private function fetch() as Void {
        _asked = true;
        _error = null;
        _parts = null;
        // Not kept in a member: the request points back here, and Monkey C never frees two objects that hold each other.
        var request = new FeedRequest(method(:onStory));
        request.send({"id" => _editionId, "s" => _place});
        WatchUi.requestUpdate();
    }

    function onStory(data as Dictionary?, error as String?) as Void {
        if (data != null && data["b"] != null) {
            _body = data["b"].toString();
        } else {
            _error = error != null ? error : "Story not found";
        }
        _parts = null;
        WatchUi.requestUpdate();
    }

    function retry() as Void {
        if (_error != null) {
            fetch();
        }
    }

    // direction is 1 for further down and -1 for back up.
    function scrollPage(direction as Number) as Void {
        // Half a screen, so every line is fully inside the circle at some point.
        _scroll += direction * _screen / 2;
        limitScroll();
        WatchUi.requestUpdate();
    }

    private function limitScroll() as Void {
        if (_scroll > _textHeight - _screen) {
            _scroll = _textHeight - _screen;
        }
        if (_scroll < 0) {
            _scroll = 0;
        }
    }

    // Leaves room above the first line and below the last, where the round screen is narrow.
    private function layOut(dc as Graphics.Dc) as Array<Array> {
        var width = dc.getWidth() * 3 / 4;
        var y = dc.getHeight() / 5;
        var parts = [] as Array<Array>;
        var end = _body;
        if (end == null) {
            end = _error != null ? _error + ". Tap to try again." : "Loading the story…";
        }
        var texts = [
            [_headline, Graphics.FONT_TINY, Graphics.COLOR_WHITE],
            [_hit, Graphics.FONT_XTINY, Style.RED],
            [end, Graphics.FONT_XTINY, _body != null ? Graphics.COLOR_WHITE : Style.GREY]
        ] as Array<Array>;
        for (var i = 0; i < texts.size(); i++) {
            var text = texts[i][0] as String;
            if (text.length() == 0) {
                continue;
            }
            var font = texts[i][1] as Graphics.FontDefinition;
            var wrapped = Style.wrap(text, font, width, 0);
            parts.add([wrapped, font, texts[i][2], y]);
            y += dc.getTextDimensions(wrapped, font)[1] + 20;
        }
        _screen = dc.getHeight();
        _textHeight = y + dc.getHeight() / 4;
        limitScroll();
        return parts;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var parts = _parts;
        if (parts == null) {
            parts = layOut(dc);
            _parts = parts;
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        for (var i = 0; i < parts.size(); i++) {
            dc.setColor(parts[i][2] as Graphics.ColorType, Graphics.COLOR_TRANSPARENT);
            dc.drawText(dc.getWidth() / 8, (parts[i][3] as Number) - _scroll, parts[i][1] as Graphics.FontDefinition,
                parts[i][0] as String, Graphics.TEXT_JUSTIFY_LEFT);
        }
        drawPosition(dc);
    }

    // A short bar by the right edge showing how far down the story is.
    private function drawPosition(dc as Graphics.Dc) as Void {
        if (_textHeight <= _screen) {
            return;
        }
        var track = _screen / 4;
        var top = (_screen - track) / 2;
        var bar = track * _screen / _textHeight;
        if (bar < 12) {
            bar = 12;
        }
        var x = dc.getWidth() - 12;
        dc.setColor(Graphics.COLOR_DK_GRAY, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x, top, 5, track);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(x, top + (track - bar) * _scroll / (_textHeight - _screen), 5, bar);
    }
}

class StoryDelegate extends WatchUi.BehaviorDelegate {

    private var _view as StoryView;

    function initialize(view as StoryView) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onNextPage() as Boolean {
        _view.scrollPage(1);
        return true;
    }

    function onPreviousPage() as Boolean {
        _view.scrollPage(-1);
        return true;
    }

    function onSelect() as Boolean {
        _view.retry();
        return true;
    }
}
