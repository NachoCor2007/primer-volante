using System.Linq;
using PrimerVolante.MainMenu;
using PrimerVolante.UI;
using PrimerVolante.VR;
using UnityEditor;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;
using UnityEngine.UI;
using UnityEngine.XR.Interaction.Toolkit.Interactors;
using UnityEngine.XR.Interaction.Toolkit.Interactors.Visuals;

namespace PrimerVolante.Testing.Editor
{
    /// <summary>
    /// Verificación en Editor del clic de los menús (<see cref="UIClickSound"/>) y del rayo siempre visible y largo del
    /// menú principal (modo <c>keepRayVisible</c> de <see cref="UIOnlyFarCasting"/>). El comportamiento en Play Mode
    /// (rayo apuntando al cielo, clic por <c>TryClickButton</c>) se prueba con un escenario aparte.
    /// </summary>
    public static class MenuClickRayVerification
    {
        private const string SETTINGS_PATH = "Assets/Resources/UIClickSoundSettings.asset";
        private const float EPS = 0.001f;

        private static int s_Total;
        private static int s_Passed;

        [MenuItem("Tools/Primer Volante/Verify Menu Click And Ray")]
        public static void RunVerification()
        {
            s_Total = 0;
            s_Passed = 0;

            Debug.Log("=========================================================");
            Debug.Log("INICIANDO VERIFICACION DEL CLIC DE MENUS Y DEL RAYO DEL MENU PRINCIPAL");
            Debug.Log("=========================================================");

            UIClickSound.ResetForTests();
            try
            {
                VerifySettings();
                VerifyInstall();
                VerifyDedupe();
                VerifyTrigger();
                VerificationSceneUtil.WithSceneCopy(NewMainMenuSetup.SCENE_PATH, VerifyNewMainMenuScene);
            }
            finally
            {
                UIClickSound.ResetForTests();
            }

            Debug.Log("=========================================================");
            if (s_Passed == s_Total)
                Debug.Log($"RESULTADO FINAL: {s_Passed}/{s_Total} pruebas pasadas con exito!");
            else
                Debug.LogError($"[FAIL] RESULTADO FINAL: {s_Passed}/{s_Total} pruebas pasadas.");
            Debug.Log("=========================================================");
        }

        // ------------------------------------------------------------------ clic

        private static void VerifySettings()
        {
            var settings = AssetDatabase.LoadAssetAtPath<UIClickSoundSettings>(SETTINGS_PATH);
            Check(settings != null, "UIClickSoundSettings.asset existe en Assets/Resources");
            if (settings == null) return;

            Check(settings.Clip != null && AssetDatabase.GetAssetPath(settings.Clip) == "Assets/Audio/Vehicle/button_click.wav", "El clip es button_click.wav");
            Check(settings.MixerGroup != null && settings.MixerGroup.name == "Cabin", "El grupo del mixer es Cabin");
            Check(settings.MixerGroup != null && AssetDatabase.GetAssetPath(settings.MixerGroup).EndsWith("VehicleAudioMixer.mixer"), "El grupo Cabin es del VehicleAudioMixer");
            Check(settings.DedupeWindow > 0f, $"La ventana de deduplicación es > 0 ({settings.DedupeWindow:F2} s)");
            Check(Mathf.Abs(settings.Volume - 0.6f) < EPS, "Volumen 0.6");
            Check(Resources.Load<UIClickSoundSettings>(UIClickSoundSettings.ResourceName) != null, "Resources.Load encuentra los settings");
        }

        private static void VerifyInstall()
        {
            GameObject root = BuildMenu(out Button active, out Button nestedInactive, out Button inactiveParentChild);
            try
            {
                UIClickSound.Install(root.transform);
                UIClickSound.Install(root.transform);

                Button[] buttons = root.GetComponentsInChildren<Button>(true);
                Check(root.GetComponents<UIClickSound>().Length == 1, "Install idempotente: un solo UIClickSound en la raíz");
                Check(buttons.Length == 3, "El menú de prueba tiene 3 botones");
                Check(buttons.All(b => b.GetComponents<UIClickSoundTrigger>().Length == 1), "Install idempotente: un trigger por Button");
                Check(nestedInactive.GetComponent<UIClickSoundTrigger>() != null, "Cubre un botón inactivo");
                Check(inactiveParentChild.GetComponent<UIClickSoundTrigger>() != null, "Cubre un botón bajo un padre inactivo");

                // Un botón agregado después (lista poblada) se cubre en la segunda llamada.
                var late = new GameObject("Late", typeof(RectTransform), typeof(Image), typeof(Button));
                late.transform.SetParent(root.transform, false);
                UIClickSound.Install(root.transform);
                Check(late.GetComponents<UIClickSoundTrigger>().Length == 1, "Un botón agregado después se cubre al reinstalar");
                Check(root.GetComponents<UIClickSound>().Length == 1, "Reinstalar no duplica el reproductor");

                AudioSource source = root.GetComponent<AudioSource>();
                Check(source != null, "La raíz tiene una AudioSource");
                if (source != null)
                {
                    Check(Mathf.Abs(source.spatialBlend) < EPS, "AudioSource 2D (spatialBlend 0)");
                    Check(!source.playOnAwake, "AudioSource sin playOnAwake");
                    Check(source.ignoreListenerPause, "AudioSource con ignoreListenerPause");
                    Check(source.outputAudioMixerGroup != null && source.outputAudioMixerGroup.name == "Cabin", "AudioSource en el grupo Cabin");
                }
            }
            finally
            {
                Object.DestroyImmediate(root);
                UIClickSound.ResetForTests();
            }
        }

        private static void VerifyDedupe()
        {
            float now = 100f;
            UIClickSound.ResetForTests();
            UIClickSound.SetClockForTests(() => now);
            int start = UIClickSound.PlayCount;
            float window = UIClickSound.Settings.DedupeWindow;

            UIClickSound.PlayClick();
            now += window * 0.4f;
            UIClickSound.PlayClick();
            Check(UIClickSound.PlayCount - start == 1, "Dos PlayClick dentro de la ventana reproducen una sola vez");

            now += window * 2f;
            UIClickSound.PlayClick();
            Check(UIClickSound.PlayCount - start == 2, "Un PlayClick fuera de la ventana vuelve a sonar");

            now += window * 0.4f;
            UIClickSound.PlayClick();
            now += window * 0.4f;
            UIClickSound.PlayClick();
            Check(UIClickSound.PlayCount - start == 2, "La ventana se mide desde el último clic reproducido, no desde el último intento");

            UIClickSound.ResetForTests();
        }

        private static void VerifyTrigger()
        {
            GameObject root = BuildMenu(out Button active, out Button nestedInactive, out _);
            try
            {
                float now = 500f;
                UIClickSound.ResetForTests();
                UIClickSound.SetClockForTests(() => now);
                UIClickSound.Install(root.transform);
                UIClickSoundTrigger trigger = active.GetComponent<UIClickSoundTrigger>();
                float window = UIClickSound.Settings.DedupeWindow;

                var left = new PointerEventData(null) { button = PointerEventData.InputButton.Left };
                var right = new PointerEventData(null) { button = PointerEventData.InputButton.Right };

                int c = UIClickSound.PlayCount;
                trigger.OnPointerClick(left);
                Check(UIClickSound.PlayCount == c + 1, "El trigger suena con un clic izquierdo sobre un botón interactuable");

                now += window * 2f;
                c = UIClickSound.PlayCount;
                trigger.OnPointerClick(right);
                Check(UIClickSound.PlayCount == c, "El trigger no suena con el botón derecho del puntero");

                trigger.OnSubmit(null);
                Check(UIClickSound.PlayCount == c + 1, "El trigger suena con Submit");

                now += window * 2f;
                c = UIClickSound.PlayCount;
                active.interactable = false;
                trigger.OnPointerClick(left);
                trigger.OnSubmit(null);
                Check(UIClickSound.PlayCount == c, "El trigger no suena con el botón no interactuable");
                active.interactable = true;

                now += window * 2f;
                c = UIClickSound.PlayCount;
                nestedInactive.GetComponent<UIClickSoundTrigger>().OnPointerClick(left);
                Check(UIClickSound.PlayCount == c, "El trigger no suena con el botón inactivo");
            }
            finally
            {
                Object.DestroyImmediate(root);
                UIClickSound.ResetForTests();
            }
        }

        // Raíz con un botón activo, uno inactivo y otro bajo un padre inactivo.
        private static GameObject BuildMenu(out Button active, out Button inactive, out Button underInactiveParent)
        {
            var root = new GameObject("TmpClickMenu", typeof(RectTransform), typeof(Canvas));
            active = NewButton("Active", root.transform);
            inactive = NewButton("Inactive", root.transform);
            inactive.gameObject.SetActive(false);

            var panel = new GameObject("Panel", typeof(RectTransform));
            panel.transform.SetParent(root.transform, false);
            panel.SetActive(false);
            underInactiveParent = NewButton("InPanel", panel.transform);
            return root;
        }

        private static Button NewButton(string name, Transform parent)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            return go.GetComponent<Button>();
        }

        // ------------------------------------------------------------------ rayo

        private static void VerifyNewMainMenuScene(Scene scene)
        {
            var controller = VerificationSceneUtil.AllInScene<NewMainMenuController>(scene).FirstOrDefault();
            Check(controller != null, "NewMainMenu tiene NewMainMenuController");
            if (controller != null)
            {
                controller.EnsureLessonCards();
                controller.InstallClickSound();
                controller.InstallClickSound();
                Canvas canvas = controller.GetComponentInParent<Canvas>(true);
                Transform root = canvas != null ? canvas.rootCanvas.transform : controller.transform;
                Button[] buttons = root.GetComponentsInChildren<Button>(true);
                Check(buttons.Length > 0 && buttons.All(b => b.GetComponents<UIClickSoundTrigger>().Length == 1),
                    $"NewMainMenuController.InstallClickSound cubre los {buttons.Length} botones del canvas, uno por botón");
                Check(root.GetComponents<UIClickSound>().Length == 1, "NewMainMenuController deja un UIClickSound en la raíz del canvas");
            }

            NearFarInteractor interactor = VerificationSceneUtil.AllInScene<NearFarInteractor>(scene).FirstOrDefault();
            Check(interactor != null, "El rig de NewMainMenu tiene un NearFarInteractor");
            if (interactor == null) return;

            VerifyRay(interactor);
        }

        private static void VerifyStopSurface(NearFarInteractor interactor, UIOnlyFarCasting comp, CurveVisualController visual,
            GameObject persistent, float origResting)
        {
            Transform origin = interactor.farInteractionCaster != null && interactor.farInteractionCaster.castOrigin != null
                ? interactor.farInteractionCaster.castOrigin
                : interactor.transform;
            var surfaceGo = new GameObject("TmpRayStopSurface", typeof(RectTransform));
            try
            {
                var surface = (RectTransform)surfaceGo.transform;
                Vector3 o = origin.position, f = origin.forward;

                // Función pura.
                surface.SetPositionAndRotation(o + f * 1.5f, Quaternion.LookRotation(f));
                Check(Mathf.Abs(UIOnlyFarCasting.LengthToSurface(o, f, surface, 0.25f, 3f) - 1.5f) < 1e-3f, "LengthToSurface: menú a 1.5 m de frente → 1.5 m");
                Check(Mathf.Abs(UIOnlyFarCasting.LengthToSurface(o, f, surface, 0.25f, 1f) - 1f) < 1e-3f, "LengthToSurface: se acota al máximo");
                surface.SetPositionAndRotation(o + f * 0.1f, Quaternion.LookRotation(f));
                Check(Mathf.Abs(UIOnlyFarCasting.LengthToSurface(o, f, surface, 0.25f, 3f) - 0.25f) < 1e-3f, "LengthToSurface: se acota al mínimo");
                surface.SetPositionAndRotation(o - f * 1.5f, Quaternion.LookRotation(f));
                Check(Mathf.Abs(UIOnlyFarCasting.LengthToSurface(o, f, surface, 0.25f, 3f) - 3f) < 1e-3f, "LengthToSurface: menú detrás del control → máximo");
                Vector3 side = Vector3.Cross(f, Vector3.up).sqrMagnitude > 1e-4f ? Vector3.Cross(f, Vector3.up).normalized : Vector3.right;
                surface.SetPositionAndRotation(o + side * 1.5f, Quaternion.LookRotation(side));
                Check(Mathf.Abs(UIOnlyFarCasting.LengthToSurface(o, f, surface, 0.25f, 3f) - 3f) < 1e-3f, "LengthToSurface: rayo paralelo al menú → máximo");
                Check(Mathf.Abs(UIOnlyFarCasting.LengthToSurface(o, f, null, 0.25f, 3f) - 3f) < 1e-3f, "LengthToSurface: sin superficie → máximo");

                // Con el componente: el largo mínimo del visual sigue al plano del menú.
                surface.SetPositionAndRotation(o + f * 1.5f, Quaternion.LookRotation(f));
                UIOnlyFarCasting.Request(interactor, persistent, keepRayVisible: true, rayStopSurface: surface);
                comp.UpdateVisual();
                Check(comp.VisualOverridesApplied && Mathf.Abs(visual.restingVisualLineLength - 1.5f) < 1e-3f,
                    $"Con superficie de corte: el rayo mide hasta el menú (1.5 m, hay {visual.restingVisualLineLength:F2})");
                surface.SetPositionAndRotation(o + f * 8f, Quaternion.LookRotation(f));
                comp.UpdateVisual();
                Check(Mathf.Abs(visual.restingVisualLineLength - 3f) < 1e-3f, "Con superficie de corte: menú lejano → acotado a 3 m");
                surfaceGo.SetActive(false);
                comp.UpdateVisual();
                Check(Mathf.Abs(visual.restingVisualLineLength - visual.maxVisualCurveDistance) < EPS, "Superficie inactiva: vuelve al largo máximo visual");
                surfaceGo.SetActive(true);
                UIOnlyFarCasting.Release(interactor, persistent);
                Check(!comp.IsActive && Mathf.Abs(visual.restingVisualLineLength - origResting) < EPS, "Al liberar se restaura restingVisualLineLength");
            }
            finally
            {
                Object.DestroyImmediate(surfaceGo);
            }
        }

        private static void VerifyRay(NearFarInteractor interactor)
        {
            var persistent = new GameObject("TmpPersistentRequester");
            var transient = new GameObject("TmpTransientRequester");
            try
            {
                CurveVisualController visual = interactor.GetComponentsInChildren<CurveVisualController>(true)
                    .FirstOrDefault(v => (Object)v.curveInteractionDataProvider == interactor);
                Check(visual != null, "El interactor tiene su CurveVisualController");
                if (visual == null) return;
                LineRenderer line = visual.GetComponentInChildren<LineRenderer>(true);
                Check(line != null, "El visual tiene LineRenderer");
                if (line == null) return;

                // En Edit Mode el LineRenderer del rig viene apagado (lo enciende el visual en Play): se lo deja visible como
                // en Play para distinguir mostrar de ocultar.
                visual.enabled = true;
                line.enabled = true;

                // Estado original de referencia (lo que ya trae el rig).
                LineDynamicsMode origMode = visual.lineDynamicsMode;
                bool origExtend = visual.extendLineToEmptyHit;
                float origResting = visual.restingVisualLineLength;
                Check(visual.customizeLinePropertiesForState, "El visual personaliza las propiedades por estado (el gradiente sin impacto se aplica)");
                Check(visual.noValidHitProperties != null, "El visual tiene noValidHitProperties");
                if (visual.noValidHitProperties == null) return;
                bool origAdjust = visual.noValidHitProperties.adjustGradient;
                Gradient origGradient = visual.noValidHitProperties.gradient;
                string origSignature = GradientSignature(origGradient);
                // El endpoint en Edit Mode no es UI: no hay ningún apuntado a la UI.
                Check(interactor.TryGetCurveEndPoint(out _) != EndPointType.UI, "Sin apuntar a la UI (endpoint distinto de UI)");

                // Solo no persistentes: el comportamiento actual (ocultar fuera de la UI) sigue igual.
                UIOnlyFarCasting.Request(interactor, transient);
                UIOnlyFarCasting comp = UIOnlyFarCasting.Get(interactor);
                Check(comp != null && comp.IsActive && !comp.KeepRayVisible, "Solo no persistentes: activo y sin modo persistente");
                comp.UpdateVisual();
                comp.UpdateVisual();
                Check(comp.VisualHidden && !visual.enabled && !line.enabled, "Solo no persistentes: el rayo se oculta fuera de la UI");
                Check(visual.lineDynamicsMode == origMode && visual.extendLineToEmptyHit == origExtend && !comp.VisualOverridesApplied,
                    "Solo no persistentes: no cambia la dinámica del visual");

                // Se suma un persistente: muestra el rayo y aplica los overrides.
                UIOnlyFarCasting.Request(interactor, persistent, keepRayVisible: true);
                Check(comp.KeepRayVisible, "Con un persistente: KeepRayVisible");
                comp.UpdateVisual();
                Check(!comp.VisualHidden && visual.enabled && line.enabled, "Con un persistente: el rayo se muestra aunque el endpoint no sea UI");
                Check(visual.lineDynamicsMode == LineDynamicsMode.Traditional, "Con un persistente: lineDynamicsMode Traditional");
                Check(visual.extendLineToEmptyHit, "Con un persistente: extendLineToEmptyHit");
                Check(Mathf.Abs(visual.restingVisualLineLength - visual.maxVisualCurveDistance) < EPS, "Con un persistente: largo mínimo igual al máximo visual (largo completo sin impacto)");
                Check(visual.noValidHitProperties.adjustGradient, "Con un persistente: adjustGradient activo");
                Check(IsKeepVisibleGradient(visual.noValidHitProperties.gradient), "Con un persistente: gradiente blanco, alpha 0 -> 0.8 (t=0.1) -> 0.8 (t=0.7) -> 0");
                Check(!ReferenceEquals(visual.noValidHitProperties.gradient, origGradient), "El gradiente aplicado es una instancia nueva (el original no se muta)");
                Check(GradientSignature(origGradient) == origSignature, "El gradiente original no se mutó");

                for (int i = 0; i < 5; i++) comp.UpdateVisual();
                Check(!comp.VisualHidden && visual.enabled && line.enabled, "Con un persistente: nunca se oculta en LateUpdate");

                // Liberar el no persistente no cambia nada.
                UIOnlyFarCasting.Release(interactor, transient);
                comp.UpdateVisual();
                Check(comp.IsActive && comp.KeepRayVisible && !comp.VisualHidden && visual.enabled && line.enabled
                      && visual.lineDynamicsMode == LineDynamicsMode.Traditional && visual.extendLineToEmptyHit,
                    "Liberar el no persistente (con un persistente vigente) no cambia nada");

                // Al liberar el último se restauran los valores originales.
                UIOnlyFarCasting.Release(interactor, persistent);
                Check(!comp.IsActive, "Al liberar el último solicitante el componente se desactiva");
                Check(visual.lineDynamicsMode == origMode, "Se restaura lineDynamicsMode");
                Check(visual.extendLineToEmptyHit == origExtend, "Se restaura extendLineToEmptyHit");
                Check(Mathf.Abs(visual.restingVisualLineLength - origResting) < EPS, "Se restaura restingVisualLineLength");
                Check(visual.noValidHitProperties.adjustGradient == origAdjust, "Se restaura adjustGradient");
                Check(GradientSignature(visual.noValidHitProperties.gradient) == origSignature, "Se restaura el gradiente original");
                Check(!ReferenceEquals(visual.noValidHitProperties.gradient, null) || origGradient == null, "El gradiente restaurado no es nulo");
                Check(visual.enabled && line.enabled, "El visual queda habilitado");

                // Persistente liberado antes que el no persistente: el rayo vuelve al modo de ocultar.
                UIOnlyFarCasting.Request(interactor, transient);
                UIOnlyFarCasting.Request(interactor, persistent, keepRayVisible: true);
                comp.UpdateVisual();
                UIOnlyFarCasting.Release(interactor, persistent);
                comp.UpdateVisual();
                comp.UpdateVisual();
                Check(comp.IsActive && !comp.KeepRayVisible && !comp.VisualOverridesApplied
                      && visual.lineDynamicsMode == origMode && Mathf.Abs(visual.restingVisualLineLength - origResting) < EPS && GradientSignature(visual.noValidHitProperties.gradient) == origSignature,
                    "Al salir el último persistente (queda un no persistente) se restauran los overrides");
                Check(comp.VisualHidden, "Al salir el último persistente vuelve a ocultarse fuera de la UI");
                UIOnlyFarCasting.Release(interactor, transient);
                Check(!comp.IsActive && visual.enabled && line.enabled, "Todo liberado: el visual vuelve a su estado original");

                // Superficie de corte (el canvas del menú): el rayo sin impacto mide hasta su plano, entre 0.25 y 3 m.
                VerifyStopSurface(interactor, comp, visual, persistent, origResting);

                // Un persistente destruido sin liberar no deja el rayo trabado.
                var doomed = new GameObject("TmpDoomedRequester");
                UIOnlyFarCasting.Request(interactor, doomed, keepRayVisible: true);
                comp.UpdateVisual();
                Check(comp.VisualOverridesApplied, "Un persistente nuevo vuelve a aplicar los overrides");
                Object.DestroyImmediate(doomed);
                Check(!comp.KeepRayVisible && comp.ActiveRequesterCount == 0, "Un persistente destruido se poda");
                comp.UpdateVisual();
                Object.DestroyImmediate(comp);
                Check(visual.lineDynamicsMode == origMode && visual.extendLineToEmptyHit == origExtend
                      && GradientSignature(visual.noValidHitProperties.gradient) == origSignature,
                    "Destruir el componente (OnDestroy) restaura los valores originales");
            }
            finally
            {
                Object.DestroyImmediate(persistent);
                Object.DestroyImmediate(transient);
            }
        }

        private static string GradientSignature(Gradient g)
        {
            if (g == null) return "null";
            return string.Join("|", g.colorKeys.Select(k => $"c{k.time:F3}:{k.color}")) + "#" +
                   string.Join("|", g.alphaKeys.Select(k => $"a{k.time:F3}:{k.alpha:F3}"));
        }

        private static bool IsKeepVisibleGradient(Gradient g)
        {
            if (g == null) return false;
            if (g.colorKeys.Any(k => k.color != Color.white)) return false;
            return Mathf.Abs(g.Evaluate(0f).a) < EPS
                && Mathf.Abs(g.Evaluate(0.1f).a - 0.8f) < EPS
                && Mathf.Abs(g.Evaluate(0.4f).a - 0.8f) < EPS
                && Mathf.Abs(g.Evaluate(0.7f).a - 0.8f) < EPS
                && Mathf.Abs(g.Evaluate(1f).a) < EPS;
        }

        private static void Check(bool condition, string testName)
        {
            s_Total++;
            if (condition)
            {
                s_Passed++;
                Debug.Log($"  [PASS] {testName}");
            }
            else
            {
                Debug.LogError($"  [FAIL] {testName}");
            }
        }
    }
}
