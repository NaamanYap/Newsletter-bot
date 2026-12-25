import Toybox.Application.Storage;
import Toybox.Lang;

// The edition kept on the watch, so its headlines open without the phone.
//   "edition"  { "id", "ed", "date", "top", "sec" => [ [name, place in the digest, story count], … ] }
//   "s0", "s1"…  each section's stories as [headline, quick hit]; separate, as one saved value can hold only 32 KB
module Edition {

    // Returns false if it couldn't be saved, in which case no edition is left behind half written.
    function save(data as Dictionary) as Boolean {
        var sections = data["sec"] as Array<Dictionary>?;
        if (sections == null || sections.size() == 0) {
            return false;
        }
        var index = [] as Array<Array>;
        var before = sectionCount();
        try {
            Storage.deleteValue("edition");
            for (var i = 0; i < sections.size(); i++) {
                var stories = sections[i]["s"] as Array<Array>;
                Storage.setValue("s" + i, stories as Storage.ValueType);
                index.add([sections[i]["t"], sections[i]["n"], stories.size()]);
            }
            for (var i = sections.size(); i < before; i++) {
                Storage.deleteValue("s" + i);
            }
            var first = sections[0]["s"] as Array<Array>;
            Storage.setValue("edition", {
                "id" => data["id"],
                "ed" => data["ed"],
                "date" => data["date"],
                "top" => first[0][0],
                "sec" => index
            } as Storage.ValueType);
        } catch (ex) {
            Storage.clearValues();
            return false;
        }
        return true;
    }

    function load() as Dictionary? {
        return Storage.getValue("edition") as Dictionary?;
    }

    function stories(section as Number) as Array<Array> {
        var saved = Storage.getValue("s" + section) as Array<Array>?;
        return saved != null ? saved : [] as Array<Array>;
    }

    function sectionCount() as Number {
        var edition = load();
        return edition != null ? (edition["sec"] as Array).size() : 0;
    }
}
