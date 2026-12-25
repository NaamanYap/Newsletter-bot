import Toybox.Communications;
import Toybox.Lang;

// One request to the feed. The callback gets the reply, or null and a message to show.
class FeedRequest {

    static const NO_PHONE = "Your phone isn't connected";

    private var _callback as Method(data as Dictionary?, error as String?) as Void;

    function initialize(callback as Method(data as Dictionary?, error as String?) as Void) {
        _callback = callback;
    }

    function send(params as Dictionary<Object, Object>) as Void {
        // Only the newest request matters; one left behind by a closed screen would hold it up.
        Communications.cancelAllRequests();
        params.put("t", Config.FEED_KEY);
        Communications.makeWebRequest(Config.FEED_URL, params, {
            :method => Communications.HTTP_REQUEST_METHOD_GET,
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        }, method(:onResponse));
    }

    function onResponse(code as Number, data as Communications.ContentType or Null) as Void {
        if (code != 200) {
            _callback.invoke(null, errorText(code));
        } else if (!(data instanceof Dictionary)) {
            _callback.invoke(null, "The feed sent something unexpected");
        } else if (data["e"] != null) {
            _callback.invoke(null, data["e"].toString());
        } else {
            _callback.invoke(data, null);
        }
    }

    // The code is shown for anything unusual, so it can be looked up.
    private function errorText(code as Number) as String {
        if (code == Communications.BLE_CONNECTION_UNAVAILABLE) {
            return NO_PHONE;
        }
        if (code == Communications.BLE_HOST_TIMEOUT || code == Communications.BLE_SERVER_TIMEOUT ||
            code == Communications.NETWORK_REQUEST_TIMED_OUT) {
            return "The feed took too long (" + code + ")";
        }
        if (code == Communications.NETWORK_RESPONSE_TOO_LARGE || code == Communications.NETWORK_RESPONSE_OUT_OF_MEMORY) {
            return "The edition is too big (" + code + ")";
        }
        return "Couldn't load (" + code + ")";
    }
}
