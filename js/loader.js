/* Loads libraries (with fallbacks), then the site code in order. */

(function () {
  function load(list, test, done) {
    var i = 0;
    (function next() {
      if (test()) return done(true);
      if (i >= list.length) return done(false);
      var s = document.createElement("script");
      s.src = list[i++];
      s.async = false;
      s.onload = next;
      s.onerror = next;
      document.head.appendChild(s);
    })();
  }
  window.__libs = new Promise(function (res) {
    load(
      [
        "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js",
        "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js",
        "js/vendor/gsap.min.js",
      ],
      function () {
        return window.gsap;
      },
      function (ok1) {
        if (!ok1) return res(false);
        load(
          [
            "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js",
            "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js",
            "js/vendor/ScrollTrigger.min.js",
          ],
          function () {
            return window.ScrollTrigger;
          },
          function (ok2) {
            if (!ok2) return res(false);
            load(
              [
                "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
                "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js",
                "js/vendor/three.min.js",
              ],
              function () {
                return window.THREE;
              },
              function () {
                res(true);
              },
            );
          },
        );
      },
    );
  });
})();

window.__libs.then(function (ok) {
  if (!ok) {
    var l = document.querySelector(".loader-inner");
    if (l)
      l.insertAdjacentHTML(
        "beforeend",
        '<p style="max-width:300px;text-align:center;font-size:13px;line-height:1.8;opacity:.8">کتابخانه‌های لازم (GSAP) بارگذاری نشد. اتصال اینترنت را بررسی کنید.<br>Could not load GSAP. Check your connection.</p>',
      );
    return;
  }
  ["js/data.js", "js/gl-slider.js", "js/main.js"].reduce(function (p, src) {
    return p.then(function () {
      return new Promise(function (r) {
        var s = document.createElement("script");
        s.src = src;
        s.onload = r;
        s.onerror = r;
        document.body.appendChild(s);
      });
    });
  }, Promise.resolve());
});
