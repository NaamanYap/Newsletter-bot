import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

// The two lists: an edition's sections, then a section's stories. Their rows are drawn here, as the watch's standard
// rows are too short for a headline.

class MenuHeading extends WatchUi.Drawable {

    private var _title as String;
    private var _note as String;

    function initialize(title as String, note as String) {
        Drawable.initialize({});
        _title = title;
        _note = note;
    }

    function draw(dc as Graphics.Dc) as Void {
        var centre = dc.getWidth() / 2;
        var bottom = dc.getHeight() - 14;
        var noteHeight = dc.getFontHeight(Graphics.FONT_XTINY);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        // The screen is narrow this near its top.
        var font = Style.nameFont(dc, _title, 280);
        dc.drawText(centre, bottom - noteHeight - dc.getFontHeight(font), font, Style.wrap(_title, font, 300, 1),
            Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Style.RED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(centre, bottom - noteHeight, Graphics.FONT_XTINY, _note, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

function headingHeight() as Number {
    return Graphics.getFontHeight(Graphics.FONT_TINY) + Graphics.getFontHeight(Graphics.FONT_XTINY) + 70;
}

class SectionMenu extends WatchUi.CustomMenu {

    function initialize(edition as Dictionary, saved as Boolean) {
        CustomMenu.initialize(120, Graphics.COLOR_BLACK, {
            :title => new MenuHeading(edition["ed"] as String,
                (saved ? "Saved · " : "") + (edition["date"] as String)),
            :titleItemHeight => headingHeight(),
            :theme => null
        });
        var sections = edition["sec"] as Array<Array>;
        for (var i = 0; i < sections.size(); i++) {
            addItem(new SectionRow(i, sections[i][0] as String, sections[i][2] as Number));
        }
    }
}

class SectionRow extends WatchUi.CustomMenuItem {

    private var _name as String;
    private var _count as Number;

    function initialize(index as Number, name as String, count as Number) {
        CustomMenuItem.initialize(index, {});
        _name = name;
        _count = count;
    }

    function draw(dc as Graphics.Dc) as Void {
        var left = dc.getWidth() / 8;
        var width = dc.getWidth() * 3 / 4;
        var font = Style.nameFont(dc, _name, width);
        var nameHeight = dc.getFontHeight(font);
        var top = (dc.getHeight() - nameHeight - dc.getFontHeight(Graphics.FONT_XTINY)) / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left, top, font, Style.wrap(_name, font, width, 1), Graphics.TEXT_JUSTIFY_LEFT);
        dc.setColor(Style.GREY, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left, top + nameHeight, Graphics.FONT_XTINY, _count + (_count == 1 ? " story" : " stories"),
            Graphics.TEXT_JUSTIFY_LEFT);
    }
}

class SectionMenuDelegate extends WatchUi.Menu2InputDelegate {

    private var _edition as Dictionary;

    function initialize(edition as Dictionary) {
        Menu2InputDelegate.initialize();
        _edition = edition;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var index = item.getId() as Number;
        var section = (_edition["sec"] as Array<Array>)[index];
        var stories = Edition.stories(index);
        WatchUi.pushView(new StoryMenu(section[0] as String, stories),
            new StoryMenuDelegate(_edition["id"] as String, section[1] as Number, stories), WatchUi.SLIDE_LEFT);
    }
}

const HEADLINE_LINES = 5;

class StoryMenu extends WatchUi.CustomMenu {

    function initialize(name as String, stories as Array<Array>) {
        CustomMenu.initialize(HEADLINE_LINES * Graphics.getFontHeight(Graphics.FONT_XTINY) + 30, Graphics.COLOR_BLACK, {
            :title => new MenuHeading(name, stories.size() + (stories.size() == 1 ? " story" : " stories")),
            :titleItemHeight => headingHeight(),
            :theme => null
        });
        for (var i = 0; i < stories.size(); i++) {
            addItem(new StoryRow(i, stories[i][0] as String));
        }
    }
}

class StoryRow extends WatchUi.CustomMenuItem {

    private var _headline as String;

    function initialize(index as Number, headline as String) {
        CustomMenuItem.initialize(index, {});
        _headline = headline;
    }

    function draw(dc as Graphics.Dc) as Void {
        var text = Style.wrap(_headline, Graphics.FONT_XTINY, dc.getWidth() * 3 / 4, HEADLINE_LINES);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() / 8, dc.getHeight() / 2, Graphics.FONT_XTINY, text,
            Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

class StoryMenuDelegate extends WatchUi.Menu2InputDelegate {

    private var _editionId as String;
    private var _section as Number;
    private var _stories as Array<Array>;

    function initialize(editionId as String, section as Number, stories as Array<Array>) {
        Menu2InputDelegate.initialize();
        _editionId = editionId;
        _section = section;
        _stories = stories;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var index = item.getId() as Number;
        var story = _stories[index];
        var view = new StoryView(story[0] as String, story[1] as String, _editionId, _section + "-" + index);
        WatchUi.pushView(view, new StoryDelegate(view), WatchUi.SLIDE_LEFT);
    }
}
