<?php
# The wiki's settings (MediaWiki, the software Wikipedia runs on), for wiki.gameoflife.digital.
#
# This is the TEMPLATE in the repository. It holds no secrets. deploy/community-setup.sh fills in the
# @@...@@ places and writes the real file to /etc/wiki/LocalSettings.php (owner root, group wiki, mode 640),
# with a link to it from the MediaWiki folder. Change settings here, in the repository, and run the script
# again: a change made by hand in /etc/wiki/LocalSettings.php is overwritten (the script keeps a copy).
#
# MediaWiki itself is used exactly as its makers ship it: nothing in its code is changed, so its security
# updates keep coming. Every setting is explained on https://www.mediawiki.org/wiki/Manual:Configuration_settings
# What is chosen here, and why, in plain words: deploy/wiki/SETTINGS.md

if ( !defined( 'MEDIAWIKI' ) ) {
	exit;
}

## The site
$wgSitename = 'Game of Life wiki';
$wgMetaNamespace = 'Wiki';
$wgLanguageCode = 'en';
$wgLocaltimezone = 'UTC';

## Addresses: pages live at https://@@WIKI_HOST@@/wiki/Page_name
$wgServer = 'https://@@WIKI_HOST@@';
$wgCanonicalServer = $wgServer;
$wgScriptPath = '';
$wgResourceBasePath = $wgScriptPath;
$wgArticlePath = '/wiki/$1';
$wgUsePathInfo = true;
# Caddy in front gives every visitor HTTPS. Cookies only ever travel over HTTPS.
$wgForceHTTPS = true;
$wgCookieSecure = true;
$wgCookieSameSite = 'Lax';

## The database: one SQLite file, outside the folder the web server shows.
$wgDBtype = 'sqlite';
$wgDBserver = '';
$wgDBname = 'wiki';
$wgDBuser = '';
$wgDBpassword = '';
$wgSQLiteDataDir = '/var/lib/wiki/data';

## Caches: APCu in memory, sessions in the database (they survive a restart of PHP).
$wgMainCacheType = CACHE_ACCEL;
$wgSessionCacheType = CACHE_DB;
$wgMemCachedServers = [];
# The interface's translations, kept as files (faster than in the database). Only the user "wiki" writes here.
$wgCacheDirectory = '/var/lib/wiki/cache';

## Secrets. Made on the server, kept in /etc/game/community.env (root only). Never in the repository.
$wgSecretKey = '@@SECRET_KEY@@';
$wgUpgradeKey = '@@UPGRADE_KEY@@';
$wgAuthenticationTokenVersion = '1';

## Nothing from anywhere else, nothing sent anywhere else
# No uploads: no pictures, no files. Only text.
$wgEnableUploads = false;
# No pictures from other sites, and none from Wikimedia Commons: a visitor's browser only ever talks to this wiki.
$wgAllowExternalImages = false;
$wgUseInstantCommons = false;
# MediaWiki would send anonymous facts about this installation to mediawiki.org. Off.
$wgPingback = false;
# The page scripts are not kept in the browser's storage (it also keeps the Content-Security-Policy strict).
$wgResourceLoaderStorageEnabled = false;
# Who edited is shown by account name. The address a change came from is not written into "Recent changes".
$wgPutIPinRC = false;
$wgRCMaxAge = 90 * 24 * 3600;
$wgShowExceptionDetails = false;

## E-mail: off, unless deploy/community-setup.sh wrote /etc/wiki/email.php from the SMTP settings in
## /etc/game/community.env (then password reset by e-mail works).
$wgEnableEmail = false;
$wgEnableUserEmail = false;
if ( is_readable( '/etc/wiki/email.php' ) ) {
	require '/etc/wiki/email.php';
}

## Who may do what. Anyone may read. Only people with an account may write, and accounts are for adults.
$wgGroupPermissions['*']['read'] = true;
$wgGroupPermissions['*']['edit'] = false;
$wgGroupPermissions['*']['createpage'] = false;
$wgGroupPermissions['*']['createtalk'] = false;
$wgGroupPermissions['*']['createaccount'] = true;
$wgGroupPermissions['user']['edit'] = true;

## Adults only: making an account asks the visitor to confirm, in words, that they are 18 or older.
## (ConfirmEdit comes with MediaWiki. The notice above the form is the page MediaWiki:Signupstart.)
wfLoadExtensions( [ 'ConfirmEdit', 'ConfirmEdit/QuestyCaptcha' ] );
$wgCaptchaQuestions = [
	'This wiki is for adults only. Type this sentence to confirm it: I am 18 or older' => [ 'I am 18 or older', 'i am 18 or older' ],
];
$wgCaptchaTriggers['createaccount'] = true;
$wgCaptchaTriggers['edit'] = false;
$wgCaptchaTriggers['create'] = false;
$wgCaptchaTriggers['addurl'] = false;
$wgCaptchaTriggers['badlogin'] = true;

## Look: Vector 2022, the skin Wikipedia uses, with the fonts already on the reader's device.
wfLoadSkin( 'Vector' );
$wgDefaultSkin = 'vector-2022';
# Pip's paper: deploy/wiki/Common.css, the wiki dressed like the rest of Pip's pages. community-setup.sh copies it
# and R.P.T.P's wolf to /opt/wiki/look/ (outside what the web server shows). It is loaded as a style module on every
# page, the log-in pages too, so MediaWiki's code stays as shipped and MediaWiki:Common.css stays free.
if ( is_readable( '/opt/wiki/look/Common.css' ) ) {
	$wgResourceModules['ext.golLook'] = [
		'localBasePath' => '/opt/wiki/look',
		'remoteBasePath' => $wgScriptPath,
		'styles' => [ 'Common.css' ],
	];
	$wgHooks['BeforePageDisplay'][] = static function ( $out, $skin ) {
		$out->addModuleStyles( [ 'ext.golLook' ] );
	};
}
# "Charter/Part I" shows a link back up to "Charter".
$wgNamespacesWithSubpages[NS_MAIN] = true;
$wgDiff3 = '/usr/bin/diff3';

## Licence of the text: left empty until the owner chooses one (see deploy/wiki/SETTINGS.md).
$wgRightsPage = '';
$wgRightsUrl = '';
$wgRightsText = '';
$wgRightsIcon = '';

## Reporting, the forum and the optional public project map.
$golForumUrl = '@@FORUM_URL@@';
$wgHooks['SkinAddFooterLinks'][] = static function ( $skin, string $key, array &$footerItems ) use ( $golForumUrl ) {
	if ( $key !== 'places' ) {
		return;
	}
	$report = \MediaWiki\Title\Title::newFromText( 'Project:Report' );
	if ( $report ) {
		$footerItems['gol-report'] = \MediaWiki\Html\Html::element( 'a', [ 'href' => $report->getLocalURL() ], 'Report a problem' );
	}
	if ( $golForumUrl !== '' ) {
		$footerItems['gol-forum'] = \MediaWiki\Html\Html::element( 'a', [ 'href' => $golForumUrl ], 'Forum' );
	}
	if ( '@@RAVEN_MAP@@' === 'true' ) {
		$footerItems['gol-raven'] = \MediaWiki\Html\Html::element( 'a', [ 'href' => '/raven.html', 'rel' => 'noreferrer' ], 'Raven project map' );
	}
	# R.P.T.P's sign; Common.css draws the wolf next to it.
	$footerItems['gol-sign'] = \MediaWiki\Html\Html::element( 'span', [ 'class' => 'gol-sign' ], 'R.P.T.P 🙏❤️' );
};

## One account for the game, the forum and the wiki: the wiki signs in through the game (Google, MetaMask, or a
## name and a password), with PluggableAuth and OpenID Connect. The wiki learns the player's public name and a number
## that means them to the wiki only. Loaded only when both extensions are in extensions/ (deploy/COMMUNITY.md, "One
## account") and the game is set up on this server; until then the wiki keeps its own accounts.
$golGameIssuer = '@@GAME_ISSUER@@';
$golWikiSecret = '@@OIDC_WIKI_SECRET@@';
if ( $golGameIssuer !== '' && $golWikiSecret !== '' && is_dir( "$IP/extensions/PluggableAuth" ) && is_dir( "$IP/extensions/OpenIDConnect" ) ) {
	wfLoadExtension( 'PluggableAuth' );
	wfLoadExtension( 'OpenIDConnect' );
	$wgPluggableAuth_Config['PIP the Bot LLM'] = [
		'plugin' => 'OpenIDConnect',
		'data' => [ 'providerURL' => $golGameIssuer, 'clientID' => 'wiki', 'clientsecret' => $golWikiSecret, 'scope' => [ 'openid', 'profile', 'email' ] ],
		# A DAO member who ticked "Show that I am a DAO member" on the game's yes page comes with groups: ["dao-member"]
		# (server/oidc.js) and is put in the wiki's group of the same name; without it, or after leaving, taken out.
		'groupsyncs' => [
			[ 'type' => 'mapped', 'map' => [ 'dao-member' => [ 'groups' => [ 'dao-member' ] ] ] ],
		],
	];
	# DAO members' edits count as checked, so nobody has to look at them twice. Nothing else: one member, one say.
	$wgGroupPermissions['dao-member']['autopatrol'] = true;
	# The wiki's own administrator keeps a way in; every new account comes through the game.
	$wgPluggableAuth_EnableLocalLogin = true;
	$wgGroupPermissions['*']['createaccount'] = false;
	$wgGroupPermissions['*']['autocreateaccount'] = true;
	# The name is the player's public name (preferred_username), never an e-mail.
	$wgOpenIDConnect_UseRealNameAsUserName = false;
	$wgOpenIDConnect_UseEmailNameAsUserName = false;
	$wgOpenIDConnect_MigrateUsersByEmail = false;
}
