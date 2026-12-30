# ML Kit starts itself by creating these by name. Its own rules keep the classes but not their
# constructors, so release builds drop them and every cut fails.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
-keep class com.google.android.datatransport.cct.CctBackendFactory { <init>(); }
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_** { *; }
