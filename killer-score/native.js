// Android services for Killer Score: reward ads, the Killer Pack purchase, analytics, reviews and links.
// The game talks to window.KSN only. In a browser this file does nothing and KSN.on is false.
{
const P = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
const LIVE = /*LIVE*/false;   // scripts/build-web.mjs turns this on for `npm run android:release` only
const TEST_UNIT = 'ca-app-pub-3940256099942544/5224354917';   // Google's public test ad
const LIVE_UNIT = '';         // real rewarded unit, from the AdMob console
const PACK = 'killer_pack';
const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

const N = window.KSN = {
  on: !!P, pack: read('ks-pack') === '1', price: '', privacyForm: false, stats: read('ks-stats') !== 'off',
  onchange() {}, onlink() {}, onback() {},
  adReady: () => adState === 'ready',
  log() {}, showAd: async () => false, buy: async () => 'error', restore: async () => false,
  review() {}, store() {}, privacy() {}, setStats() {}
};
let adState = 'none';

if (P) {
  // ---------- Consent, then analytics and ads. Nothing is collected or requested before the consent check. ----------
  let canAds = false, consentKnown = false, wait = 5000, timer = 0;
  const later = fn => { clearTimeout(timer); timer = setTimeout(fn, wait); wait = Math.min(wait * 2, 120000); };
  const applyStats = () => { P.FirebaseAnalytics?.setEnabled({ enabled: consentKnown && N.stats }).catch(() => {}); };
  const readConsent = i => { canAds = !!i.canRequestAds; N.privacyForm = i.privacyOptionsRequirementStatus === 'REQUIRED'; if (canAds) consentKnown = true; applyStats(); N.onchange(); };
  async function start() {
    try {
      let info = await P.AdMob.requestConsentInfo();
      if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = { ...info, ...await P.AdMob.showConsentForm() };
      readConsent(info);
      if (!canAds) return later(start);
      await P.AdMob.initialize({ initializeForTesting: !LIVE, maxAdContentRating: 'ParentalGuidance' });
    } catch (e) { return later(start); }
    wait = 5000; load();
  }
  async function load() {
    if (adState !== 'none' || !canAds || N.pack) return;
    adState = 'loading';
    try { await P.AdMob.prepareRewardVideoAd({ adId: LIVE ? LIVE_UNIT : TEST_UNIT, isTesting: !LIVE }); adState = 'ready'; wait = 5000; }
    catch (e) { adState = 'none'; later(load); }
    N.onchange();
  }
  // True only if the player earned the reward. Closing the ad early gives nothing.
  N.showAd = async () => {
    if (adState !== 'ready') return false;
    adState = 'showing';
    let earned = false, finish; const done = new Promise(r => { finish = r; });
    const on = (name, fn) => P.AdMob.addListener(name, fn);
    const hs = await Promise.all([on('onRewardedVideoAdReward', () => { earned = true; }), on('onRewardedVideoAdDismissed', finish), on('onRewardedVideoAdFailedToShow', finish)]);
    P.AdMob.showRewardVideoAd().catch(finish);
    await done;
    hs.forEach(h => h.remove()); adState = 'none'; load();
    return earned;
  };
  N.privacy = async () => { try { await P.AdMob.showPrivacyOptionsForm(); readConsent(await P.AdMob.requestConsentInfo()); } catch (e) {} };

  // ---------- Analytics ----------
  N.log = (name, params = {}) => { if (N.stats && consentKnown) P.FirebaseAnalytics?.logEvent({ name, params }).catch(() => {}); };
  N.setStats = on => { N.stats = on; write('ks-stats', on ? 'on' : 'off'); applyStats(); };

  // ---------- Killer Pack: a one-time purchase that Google Play remembers ----------
  const own = yes => { if (N.pack !== yes) { N.pack = yes; write('ks-pack', yes ? '1' : '0'); } N.onchange(); };
  async function handle(tx) {
    if (tx?.productIdentifier !== PACK || tx.purchaseState !== '1') return false;   // '0' is a payment still pending
    own(true);
    // Play refunds a purchase that is not acknowledged within 3 days.
    if (!tx.isAcknowledged) await P.NativePurchases.acknowledgePurchase({ purchaseToken: tx.purchaseToken }).catch(() => {});
    return true;
  }
  N.restore = async () => {   // Google Play is the record of who owns the pack; throws when Play can't be reached
    const { purchases } = await P.NativePurchases.getPurchases({ productType: 'inapp' });
    let owned = false;
    for (const tx of purchases) owned = await handle(tx) || owned;
    if (!owned) own(false);
    return owned;
  };
  async function price() {
    if (N.price) return;
    try { N.price = (await P.NativePurchases.getProducts({ productIdentifiers: [PACK], productType: 'inapp' })).products[0]?.priceString || ''; N.onchange(); } catch (e) {}
  }
  N.buy = async () => {
    await price();
    if (!N.price) return 'unavailable';
    try { return await handle(await P.NativePurchases.purchaseProduct({ productIdentifier: PACK, productType: 'inapp', autoAcknowledgePurchases: false })) ? 'bought' : 'pending'; }
    catch (e) {
      if (e.code === 'USER_CANCELED') return 'cancelled';
      if (e.code === 'PURCHASE_PENDING') return 'pending';
      if (e.code === 'ITEM_ALREADY_OWNED') return await N.restore().catch(() => false) ? 'bought' : 'error';
      return 'error';
    }
  };
  P.NativePurchases?.configure({ autoFinishTransactions: false }).catch(() => {});
  P.NativePurchases?.addListener('transactionUpdated', handle);
  N.restore().catch(() => {}); price();

  // ---------- Reviews, store page, links, back button ----------
  N.review = () => P.AppReview?.requestReview().catch(() => {});   // Google decides whether its dialog appears
  N.store = () => P.AppReview?.openAppStore().catch(() => {});
  P.App?.addListener('appUrlOpen', e => N.onlink(e.url));
  P.App?.getLaunchUrl().then(r => r?.url && N.onlink(r.url)).catch(() => {});
  P.App?.addListener('backButton', () => N.onback() || P.App.minimizeApp());
  start();
}
}
