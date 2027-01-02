#!/usr/bin/env python3
"""يولّد Boura.xcodeproj (آيفون وآيباد وماك معًا). تغيير الإعدادات الدائم يكون هنا، ثم: python3 apple/tools/make_project.py"""
import hashlib, pathlib
P = pathlib.Path(__file__).resolve().parents[1]
VERSION, BUILD = "1.5.0", "1"
ID = lambda k: hashlib.md5(("boura" + k).encode()).hexdigest()[:24].upper()
q = lambda v: '"' + str(v).replace('"', '\\"') + '"'
swift = sorted(f.name for f in (P / "Boura").glob("*.swift"))
res = {"Assets.xcassets": "folder.assetcatalog", "Web": "folder", "PrivacyInfo.xcprivacy": "text.xml"}
other = {"Info.plist": "text.plist.xml", "Mac.entitlements": "text.plist.entitlements"}
o = []
def add(k, isa, **kw):
    f = "".join(f" {a} = {('(' + ' '.join(x + ',' for x in v) + ')') if isinstance(v, list) else ('{' + ' '.join(f'{q(a)} = {q(b)};' for a, b in v.items()) + '}') if isinstance(v, dict) else v};" for a, v in kw.items())
    o.append(f"\t\t{ID(k)} = {{isa = {isa};{f} }};")
for f in swift:
    add("ref" + f, "PBXFileReference", lastKnownFileType="sourcecode.swift", path=q(f), sourceTree=q("<group>"))
    add("bf" + f, "PBXBuildFile", fileRef=ID("ref" + f))
for f, t in res.items():
    add("ref" + f, "PBXFileReference", lastKnownFileType=t, path=q(f), sourceTree=q("<group>"))
    add("bf" + f, "PBXBuildFile", fileRef=ID("ref" + f))
for f, t in other.items():
    add("ref" + f, "PBXFileReference", lastKnownFileType=t, path=q(f), sourceTree=q("<group>"))
add("app", "PBXFileReference", explicitFileType="wrapper.application", includeInIndex=0, path="Boura.app", sourceTree="BUILT_PRODUCTS_DIR")
add("main", "PBXGroup", children=[ID("src"), ID("products")], sourceTree=q("<group>"))
add("src", "PBXGroup", children=[ID("ref" + f) for f in [*swift, *res, *other]], path="Boura", sourceTree=q("<group>"))
add("products", "PBXGroup", children=[ID("app")], name="Products", sourceTree=q("<group>"))
ph = dict(buildActionMask=2147483647, runOnlyForDeploymentPostprocessing=0)
add("sources", "PBXSourcesBuildPhase", files=[ID("bf" + f) for f in swift], **ph)
add("resources", "PBXResourcesBuildPhase", files=[ID("bf" + f) for f in res], **ph)
add("frameworks", "PBXFrameworksBuildPhase", files=[], **ph)
add("target", "PBXNativeTarget", buildConfigurationList=ID("tcl"), buildPhases=[ID("sources"), ID("frameworks"), ID("resources")], buildRules=[], dependencies=[], name="Boura", productName="Boura", productReference=ID("app"), productType=q("com.apple.product-type.application"))
add("project", "PBXProject", attributes={"BuildIndependentTargetsInParallel": 1, "LastUpgradeCheck": 2600}, buildConfigurationList=ID("pcl"), compatibilityVersion=q("Xcode 14.0"), developmentRegion="ar", hasScannedForEncodings=0, knownRegions=["ar", "en", "Base"], mainGroup=ID("main"), productRefGroup=ID("products"), projectDirPath=q(""), projectRoot=q(""), targets=[ID("target")])
base = dict(ALWAYS_SEARCH_USER_PATHS="NO", CLANG_ENABLE_MODULES="YES", ENABLE_USER_SCRIPT_SANDBOXING="YES", IPHONEOS_DEPLOYMENT_TARGET="15.0", SDKROOT="iphoneos", SWIFT_VERSION="5.0", GCC_C_LANGUAGE_STANDARD="gnu17")
add("pDebug", "XCBuildConfiguration", name="Debug", buildSettings={**base, "ONLY_ACTIVE_ARCH": "YES", "ENABLE_TESTABILITY": "YES", "SWIFT_OPTIMIZATION_LEVEL": "-Onone", "SWIFT_ACTIVE_COMPILATION_CONDITIONS": "DEBUG", "DEBUG_INFORMATION_FORMAT": "dwarf"})
add("pRelease", "XCBuildConfiguration", name="Release", buildSettings={**base, "SWIFT_COMPILATION_MODE": "wholemodule", "SWIFT_OPTIMIZATION_LEVEL": "-O", "VALIDATE_PRODUCT": "YES", "DEBUG_INFORMATION_FORMAT": "dwarf-with-dsym",
    # حماية الكود: حذف الرموز والأسماء من النسخة المنشورة
    "DEPLOYMENT_POSTPROCESSING": "YES", "STRIP_INSTALLED_PRODUCT": "YES", "STRIP_STYLE": "all", "STRIP_SWIFT_SYMBOLS": "YES", "DEAD_CODE_STRIPPING": "YES", "SWIFT_REFLECTION_METADATA_LEVEL": "none"})
t = dict(ASSETCATALOG_COMPILER_APPICON_NAME="AppIcon", CODE_SIGN_STYLE="Automatic", DEVELOPMENT_TEAM="", MARKETING_VERSION=VERSION, CURRENT_PROJECT_VERSION=BUILD, GENERATE_INFOPLIST_FILE="NO", INFOPLIST_FILE="Boura/Info.plist", PRODUCT_NAME="$(TARGET_NAME)", TARGETED_DEVICE_FAMILY="1,2,6", SUPPORTS_MACCATALYST="YES", SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD="NO", DERIVE_MACCATALYST_PRODUCT_BUNDLE_IDENTIFIER="NO", ENABLE_HARDENED_RUNTIME="YES", LD_RUNPATH_SEARCH_PATHS="$(inherited) @executable_path/Frameworks @executable_path/../Frameworks")
# مكتبة libswiftWebKit غير موجودة في الأنظمة الأقدم من 18.4، فتُربط ربطًا ضعيفًا حتى لا ينهار التطبيق عند الفتح
t["OTHER_LDFLAGS[sdk=iphone*]"] = "$(inherited) -L$(SDKROOT)/System/Cryptexes/OS/usr/lib/swift -Wl,-weak-lswiftWebKit"
t["CODE_SIGN_ENTITLEMENTS[sdk=macosx*]"] = "Boura/Mac.entitlements"
add("tDebug", "XCBuildConfiguration", name="Debug", buildSettings={**t, "PRODUCT_BUNDLE_IDENTIFIER": "com.almaateeq.boura.dev"})
add("tRelease", "XCBuildConfiguration", name="Release", buildSettings={**t, "PRODUCT_BUNDLE_IDENTIFIER": "com.almaateeq.boura"})
for a, b in (("pcl", "p"), ("tcl", "t")):
    add(a, "XCConfigurationList", buildConfigurations=[ID(b + "Debug"), ID(b + "Release")], defaultConfigurationIsVisible=0, defaultConfigurationName="Release")
(P / "Boura.xcodeproj/xcshareddata/xcschemes").mkdir(parents=True, exist_ok=True)
(P / "Boura.xcodeproj/project.pbxproj").write_text("// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = { };\n\tobjectVersion = 56;\n\tobjects = {\n" + "\n".join(o) + f"\n\t}};\n\trootObject = {ID('project')};\n}}\n")
ref = f'<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="{ID("target")}" BuildableName="Boura.app" BlueprintName="Boura" ReferencedContainer="container:Boura.xcodeproj"/>'
(P / "Boura.xcodeproj/xcshareddata/xcschemes/Boura.xcscheme").write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="2600" version="1.7">
  <BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES"><BuildActionEntries><BuildActionEntry buildForTesting="YES" buildForRunning="YES" buildForProfiling="YES" buildForArchiving="YES" buildForAnalyzing="YES">{ref}</BuildActionEntry></BuildActionEntries></BuildAction>
  <LaunchAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle="0" useCustomWorkingDirectory="NO" debugDocumentVersioning="YES" allowLocationSimulation="YES"><BuildableProductRunnable runnableDebuggingMode="0">{ref}</BuildableProductRunnable></LaunchAction>
  <ProfileAction buildConfiguration="Release"><BuildableProductRunnable runnableDebuggingMode="0">{ref}</BuildableProductRunnable></ProfileAction>
  <AnalyzeAction buildConfiguration="Debug"/><ArchiveAction buildConfiguration="Release" revealArchiveInOrganizer="YES"/>
</Scheme>
''')
print("تم", VERSION, BUILD)
