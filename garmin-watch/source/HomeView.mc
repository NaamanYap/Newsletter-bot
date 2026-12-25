import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// The first screen: fetches the newest edition, then makes way for the list of sections. With no phone nearby it opens
// the edition saved last time. Any other problem is shown first, or a broken feed would look like a missing phone.
class HomeView extends WatchUi.View {

    private var _asked as Boolean = false;
    private var _error as String?;
    private var _left as Boolean = false;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        if (!_asked) {
            fetch();
        }
    }

    function fetch() as Void {
        _asked = true;
        _error = null;
        var request = new FeedRequest(method(:onEdition));
        request.send({});
        WatchUi.requestUpdate();
    }

    function onEdition(data as Dictionary?, error as String?) as Void {
        // The saved edition was opened while this one was on its way: leave it alone, as it is being read.
        if (_left) {
            return;
        }
        if (data != null) {
            if (Edition.save(data)) {
                openSections(false);
                return;
            }
            error = "No stories could be saved";
        }
        if (FeedRequest.NO_PHONE.equals(error) && Edition.load() != null) {
            openSections(true);
            return;
        }
        _error = error;
        WatchUi.requestUpdate();
    }

    // A tap opens the saved edition, without waiting for the new one. With none saved, it tries again after an error.
    function onTap() as Void {
        if (_left) {
            return;
        }
        if (Edition.load() != null) {
            openSections(true);
        } else if (_error != null) {
            fetch();
        }
    }

    private function openSections(saved as Boolean) as Void {
        var edition = Edition.load();
        if (edition == null) {
            return;
        }
        _left = true;
        WatchUi.switchToView(new SectionMenu(edition, saved), new SectionMenuDelegate(edition), WatchUi.SLIDE_LEFT);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var error = _error;
        var middle = dc.getHeight() / 2;
        var centre = dc.getWidth() / 2;
        var both = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(centre, middle - 90, Graphics.FONT_MEDIUM, "Wire Room", both);
        dc.setColor(Style.RED, Graphics.COLOR_TRANSPARENT);
        dc.fillRectangle(centre - 30, middle - 45, 60, 6);

        var message = error != null ? error : "Getting the news…";
        var hint = Edition.load() != null ? "Tap for saved" : (error != null ? "Tap to try again" : "");
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centre, middle + 20, Graphics.FONT_XTINY,
            Style.wrap(message, Graphics.FONT_XTINY, dc.getWidth() * 7 / 8, 2), both);
        dc.setColor(Style.GREY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centre, middle + 100, Graphics.FONT_XTINY, hint, both);
    }
}

class HomeDelegate extends WatchUi.BehaviorDelegate {

    private var _view as HomeView;

    function initialize(view as HomeView) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onSelect() as Boolean {
        _view.onTap();
        return true;
    }
}
