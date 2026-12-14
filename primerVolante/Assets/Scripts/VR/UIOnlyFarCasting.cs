using System.Collections.Generic;
using UnityEngine;
using UnityEngine.XR.Interaction.Toolkit.Interactors;
using UnityEngine.XR.Interaction.Toolkit.Interactors.Casters;
using UnityEngine.XR.Interaction.Toolkit.Interactors.Visuals;

namespace PrimerVolante.VR
{
    /// <summary>
    /// Habilita el cast a distancia de un <see cref="NearFarInteractor"/> restringido a la capa UI.
    /// Se agrega en runtime al GameObject del interactor. Mientras haya al menos un solicitante,
    /// el rayo a distancia queda activo pero su <c>raycastMask</c> solo incluye la capa "UI", de modo que
    /// funciona con los botones/sliders de los canvas (que deben estar en esa capa: la máscara también filtra la UI)
    /// e ignora los colliders de la cabina (volante, espejos, palanca, etc.). El near caster no se toca.
    /// Varios solicitantes (HUD de la lección, menú in-game) pueden convivir: el estado original se guarda
    /// al entrar el primero y se restaura al salir el último.
    /// Además, mientras el modo está activo, el rayo visible (<see cref="CurveVisualController"/> + <c>LineRenderer</c>)
    /// solo se muestra cuando apunta a un elemento de UI; fuera de la UI se oculta tras un pequeño margen.
    /// Un solicitante puede pedir además que el rayo quede siempre visible y largo (<c>keepRayVisible</c>, p. ej. el menú
    /// principal): mientras haya al menos uno, el visual no se oculta y se fuerzan <c>Traditional</c>, <c>extendLineToEmptyHit</c> y
    /// un gradiente visible para el caso sin impacto y el largo mínimo igual al máximo (la línea se ve completa aunque no apunte a nada),
    /// o, si el solicitante pasó una superficie de corte (el canvas del menú), igual a la distancia hasta su plano; al salir el último se restauran los valores originales.
    /// Se resuelve en este mismo componente (y no en uno hermano) porque comparte el ciclo de vida y el conteo de
    /// solicitantes: el visual se gobierna exactamente mientras el modo UI-only está aplicado.
    /// </summary>
    [DisallowMultipleComponent]
    public class UIOnlyFarCasting : MonoBehaviour
    {
        [Tooltip("Segundos que el rayo permanece visible tras perder el apuntado a la UI (evita parpadeo en bordes y al arrastrar sliders).")]
        [SerializeField] private float m_HideDelay = 0.12f;

        [Tooltip("Largo máximo (m) del rayo persistente cuando tiene una superficie de corte (el menú): al apuntar casi paralelo " +
                 "al menú o fuera de él no se estira más que esto.")]
        [SerializeField] private float m_MaxStopSurfaceRayLength = 3f;

        // Largo mínimo del rayo persistente con superficie de corte (con el menú detrás del control).
        private const float k_MinStopSurfaceRayLength = 0.25f;

        private const string k_UILayerName = "UI";

        private readonly HashSet<Object> m_Requesters = new HashSet<Object>();
        private readonly HashSet<Object> m_PersistentRequesters = new HashSet<Object>();
        private readonly Dictionary<Object, RectTransform> m_StopSurfaces = new Dictionary<Object, RectTransform>();
        private readonly List<Object> m_PruneBuffer = new List<Object>();

        private NearFarInteractor m_Interactor;
        private CurveInteractionCaster m_Caster;
        private bool m_Applied;
        private bool m_OriginalEnableFarCasting;
        private LayerMask m_OriginalRaycastMask;

        private CurveVisualController m_Visual;
        private LineRenderer m_Line;
        private bool m_VisualLookupDone;
        private bool m_VisualCaptured;
        private bool m_OriginalVisualEnabled;
        private bool m_OriginalLineEnabled;
        private bool m_VisualShown;
        private float m_LastUITime = float.NegativeInfinity;

        // Overrides del visual para los solicitantes persistentes (rayo siempre visible y largo).
        private bool m_OverridesApplied;
        private LineDynamicsMode m_OriginalLineDynamicsMode;
        private bool m_OriginalExtendLineToEmptyHit;
        private float m_OriginalRestingLineLength;
        private bool m_OriginalAdjustGradient;
        private Gradient m_OriginalNoHitGradient;

        // Gradiente del rayo sin impacto con keepRayVisible: blanco, transparente en el origen, 0.8 de t=0.1 a t=0.7 y se desvanece en la punta.
        private const float k_KeepVisibleAlpha = 0.8f;

        /// <summary>true mientras hay al menos un solicitante y el rayo está restringido a la UI.</summary>
        public bool IsActive => m_Applied;

        /// <summary>Cantidad de solicitantes vigentes (sin contar los destruidos).</summary>
        public int ActiveRequesterCount
        {
            get
            {
                PruneDestroyedRequesters();
                return m_Requesters.Count;
            }
        }

        /// <summary>true mientras hay al menos un solicitante persistente (rayo siempre visible y largo).</summary>
        public bool KeepRayVisible
        {
            get
            {
                PruneDestroyedRequesters();
                return m_PersistentRequesters.Count > 0;
            }
        }

        /// <summary>true si los overrides del rayo persistente están aplicados al visual.</summary>
        public bool VisualOverridesApplied => m_OverridesApplied;

        /// <summary>
        /// Devuelve el componente del interactor indicado (null si no se le solicitó nunca).
        /// </summary>
        public static UIOnlyFarCasting Get(NearFarInteractor interactor)
        {
            return interactor != null ? interactor.GetComponent<UIOnlyFarCasting>() : null;
        }

        /// <summary>
        /// Solicita el rayo a distancia restringido a la UI para el interactor. Es idempotente por solicitante.
        /// </summary>
        public static void Request(NearFarInteractor interactor, Object requester)
        {
            Request(interactor, requester, false);
        }

        /// <summary>
        /// Igual que la sobrecarga de dos parámetros; con <paramref name="keepRayVisible"/> el rayo nunca se oculta y se muestra
        /// largo mientras este solicitante esté vigente (ver la descripción de la clase).
        /// </summary>
        /// <param name="rayStopSurface">
        /// Solo con <paramref name="keepRayVisible"/>: el rayo sin impacto mide hasta el plano de esta superficie (el canvas del
        /// menú), entre <c>0.25</c> m y <c>m_MaxStopSurfaceRayLength</c>, en vez del máximo visual. Así termina en el menú aunque
        /// apunte a una zona sin raycast target (fondo, encabezado) y no lo atraviesa. Null = largo máximo visual.
        /// </param>
        public static void Request(NearFarInteractor interactor, Object requester, bool keepRayVisible, RectTransform rayStopSurface = null)
        {
            if (interactor == null || requester == null) return;

            UIOnlyFarCasting component = interactor.GetComponent<UIOnlyFarCasting>();
            if (component == null)
            {
                component = interactor.gameObject.AddComponent<UIOnlyFarCasting>();
                // Estado puramente de runtime: no debe serializarse en la escena.
                component.hideFlags = HideFlags.DontSave;
            }

            component.AddRequester(interactor, requester, keepRayVisible, rayStopSurface);
        }

        /// <summary>
        /// Libera la solicitud del interactor. Al salir el último solicitante se restauran los valores originales.
        /// </summary>
        public static void Release(NearFarInteractor interactor, Object requester)
        {
            if (interactor == null || requester == null) return;

            UIOnlyFarCasting component = interactor.GetComponent<UIOnlyFarCasting>();
            if (component != null)
            {
                component.RemoveRequester(requester);
            }
        }

        private void AddRequester(NearFarInteractor interactor, Object requester, bool keepRayVisible, RectTransform rayStopSurface)
        {
            m_Requesters.Add(requester);
            if (keepRayVisible) m_PersistentRequesters.Add(requester);
            if (keepRayVisible && rayStopSurface != null) m_StopSurfaces[requester] = rayStopSurface;
            else m_StopSurfaces.Remove(requester);
            if (m_Applied) return;

            m_Interactor = interactor;
            m_Caster = interactor.farInteractionCaster as CurveInteractionCaster;
            m_OriginalEnableFarCasting = interactor.enableFarCasting;

            if (m_Caster != null)
            {
                m_OriginalRaycastMask = m_Caster.raycastMask;
                m_Caster.raycastMask = LayerMask.GetMask(k_UILayerName);
            }
            else
            {
                Debug.LogWarning($"[UIOnlyFarCasting] El far caster de '{interactor.name}' no es un CurveInteractionCaster: " +
                                 "se habilita el cast a distancia sin restringirlo a la capa UI.", interactor);
            }

            interactor.enableFarCasting = true;
            m_LastUITime = float.NegativeInfinity;
            m_Applied = true;
        }

        private void RemoveRequester(Object requester)
        {
            m_Requesters.Remove(requester);
            m_PersistentRequesters.Remove(requester);
            m_StopSurfaces.Remove(requester);
            PruneDestroyedRequesters();
            if (m_Requesters.Count == 0) Restore();
        }

        private void Restore()
        {
            if (!m_Applied) return;

            RestoreVisual();
            if (m_Interactor != null) m_Interactor.enableFarCasting = m_OriginalEnableFarCasting;
            if (m_Caster != null) m_Caster.raycastMask = m_OriginalRaycastMask;
            m_Applied = false;
        }

        private void PruneDestroyedRequesters()
        {
            PruneDestroyed(m_Requesters);
            PruneDestroyed(m_PersistentRequesters);
        }

        private void PruneDestroyed(HashSet<Object> set)
        {
            if (set.Count == 0) return;

            m_PruneBuffer.Clear();
            foreach (Object requester in set)
            {
                if (requester == null) m_PruneBuffer.Add(requester);
            }

            for (int i = 0; i < m_PruneBuffer.Count; i++)
            {
                set.Remove(m_PruneBuffer[i]);
            }
        }

        private void Update()
        {
            // Si un solicitante fue destruido sin liberar, no se deja el rayo trabado en modo UI.
            if (!m_Applied) return;

            PruneDestroyedRequesters();
            if (m_Requesters.Count == 0) Restore();
        }

        private void LateUpdate()
        {
            UpdateVisual();
        }

        /// <summary>
        /// Paso de LateUpdate: gobierna la visibilidad del rayo y los overrides del modo persistente. Público para poder
        /// ejecutarlo desde las verificaciones en Edit Mode.
        /// </summary>
        public void UpdateVisual()
        {
            if (!m_Applied || m_Interactor == null) return;

            if (!m_VisualLookupDone) FindVisual();
            if (m_Visual == null || m_Line == null) return;

            if (!m_VisualCaptured)
            {
                m_OriginalVisualEnabled = m_Visual.enabled;
                m_OriginalLineEnabled = m_Line.enabled;
                m_VisualShown = true;
                m_VisualCaptured = true;
            }

            bool keepVisible = KeepRayVisible;
            if (keepVisible)
            {
                ApplyVisualOverrides();
                UpdateStopSurfaceLength();
            }
            else
            {
                RestoreVisualOverrides();
            }

            // El interactor calcula el endpoint en su Update, por lo que acá ya es el valor del frame.
            if (m_Interactor.TryGetCurveEndPoint(out _) == EndPointType.UI) m_LastUITime = Time.unscaledTime;

            bool shouldShow = keepVisible || Time.unscaledTime - m_LastUITime <= m_HideDelay;
            if (shouldShow == m_VisualShown) return;

            m_VisualShown = shouldShow;
            if (shouldShow)
            {
                m_Visual.enabled = m_OriginalVisualEnabled;
                m_Line.enabled = m_OriginalLineEnabled;
            }
            else
            {
                // CurveVisualController.OnDisable no apaga el LineRenderer, hay que hacerlo explícitamente.
                m_Visual.enabled = false;
                m_Line.enabled = false;
            }
        }

        private void FindVisual()
        {
            m_VisualLookupDone = true;
            CurveVisualController[] visuals = m_Interactor.GetComponentsInChildren<CurveVisualController>(true);
            for (int i = 0; i < visuals.Length; i++)
            {
                if ((Object)visuals[i].curveInteractionDataProvider == m_Interactor)
                {
                    m_Visual = visuals[i];
                    break;
                }
            }

            m_Line = m_Visual != null ? m_Visual.GetComponentInChildren<LineRenderer>(true) : null;
            if (m_Visual == null || m_Line == null)
            {
                Debug.LogWarning($"[UIOnlyFarCasting] No se encontró CurveVisualController/LineRenderer para '{m_Interactor.name}': " +
                                 "el rayo no se ocultará al apuntar fuera de la UI.", m_Interactor);
            }
        }

        /// <summary>Devuelve el CurveVisualController gobernado (null si no se encontró).</summary>
        public CurveVisualController Visual => m_Visual;

        /// <summary>true si el rayo está oculto por este componente en este momento.</summary>
        public bool VisualHidden => m_VisualCaptured && !m_VisualShown;

        private void ApplyVisualOverrides()
        {
            if (m_OverridesApplied || m_Visual == null) return;

            m_OriginalLineDynamicsMode = m_Visual.lineDynamicsMode;
            m_OriginalExtendLineToEmptyHit = m_Visual.extendLineToEmptyHit;
            m_OriginalRestingLineLength = m_Visual.restingVisualLineLength;
            LineProperties props = m_Visual.noValidHitProperties;
            if (props != null)
            {
                m_OriginalAdjustGradient = props.adjustGradient;
                m_OriginalNoHitGradient = CopyGradient(props.gradient);
                props.adjustGradient = true;
                props.gradient = BuildKeepVisibleGradient();
            }

            m_Visual.lineDynamicsMode = LineDynamicsMode.Traditional;
            m_Visual.extendLineToEmptyHit = true;
            // Sin ningún impacto (EndPointType.None, p. ej. apuntando al cielo con la máscara solo de UI) XRI no hace crecer la línea:
            // queda en su largo mínimo. Con el mínimo igual al máximo visual se ve siempre el largo completo; al apuntar a la UI
            // la línea sigue terminando en el punto de impacto.
            m_Visual.restingVisualLineLength = m_Visual.maxVisualCurveDistance;
            m_OverridesApplied = true;
        }

        // Con superficie de corte, el largo mínimo del rayo (que es el largo que se ve sin impacto) se recalcula cada frame
        // hasta el plano del menú. Al apuntar a un botón la línea sigue terminando en el impacto de la UI.
        private void UpdateStopSurfaceLength()
        {
            if (!m_OverridesApplied || m_Visual == null) return;

            RectTransform surface = ActiveStopSurface();
            if (surface == null)
            {
                m_Visual.restingVisualLineLength = m_Visual.maxVisualCurveDistance;
                return;
            }

            Transform origin = m_Caster != null && m_Caster.castOrigin != null ? m_Caster.castOrigin : m_Interactor.transform;
            float max = Mathf.Min(m_MaxStopSurfaceRayLength, m_Visual.maxVisualCurveDistance);
            m_Visual.restingVisualLineLength = LengthToSurface(origin.position, origin.forward, surface, k_MinStopSurfaceRayLength, max);
        }

        private RectTransform ActiveStopSurface()
        {
            foreach (KeyValuePair<Object, RectTransform> pair in m_StopSurfaces)
            {
                if (pair.Key != null && pair.Value != null && pair.Value.gameObject.activeInHierarchy) return pair.Value;
            }

            return null;
        }

        /// <summary>
        /// Largo del rayo desde <paramref name="origin"/> en dirección <paramref name="direction"/> hasta el plano de
        /// <paramref name="surface"/>, acotado a [<paramref name="min"/>, <paramref name="max"/>]. Si el rayo no corta el plano
        /// hacia adelante (apunta en contra o paralelo), devuelve <paramref name="max"/>.
        /// </summary>
        public static float LengthToSurface(Vector3 origin, Vector3 direction, RectTransform surface, float min, float max)
        {
            if (surface == null || direction.sqrMagnitude < 1e-8f) return max;

            var plane = new Plane(surface.forward, surface.position);
            if (plane.Raycast(new Ray(origin, direction), out float distance) && distance > 0f)
            {
                return Mathf.Clamp(distance, min, max);
            }

            return max;
        }

        private void RestoreVisualOverrides()
        {
            if (!m_OverridesApplied) return;

            if (m_Visual != null)
            {
                m_Visual.lineDynamicsMode = m_OriginalLineDynamicsMode;
                m_Visual.extendLineToEmptyHit = m_OriginalExtendLineToEmptyHit;
                m_Visual.restingVisualLineLength = m_OriginalRestingLineLength;
                LineProperties props = m_Visual.noValidHitProperties;
                if (props != null)
                {
                    props.adjustGradient = m_OriginalAdjustGradient;
                    props.gradient = m_OriginalNoHitGradient;
                }
            }

            m_OriginalNoHitGradient = null;
            m_OverridesApplied = false;
        }

        // Copia profunda: el Gradient del visual es de referencia y lo reemplazamos, no lo mutamos.
        private static Gradient CopyGradient(Gradient source)
        {
            if (source == null) return null;

            Gradient copy = new Gradient();
            copy.mode = source.mode;
            copy.colorSpace = source.colorSpace;
            copy.SetKeys(source.colorKeys, source.alphaKeys);
            return copy;
        }

        private static Gradient BuildKeepVisibleGradient()
        {
            Gradient gradient = new Gradient();
            gradient.SetKeys(
                new[] { new GradientColorKey(Color.white, 0f), new GradientColorKey(Color.white, 1f) },
                new[]
                {
                    new GradientAlphaKey(0f, 0f),
                    new GradientAlphaKey(k_KeepVisibleAlpha, 0.1f),
                    new GradientAlphaKey(k_KeepVisibleAlpha, 0.7f),
                    new GradientAlphaKey(0f, 1f)
                });
            return gradient;
        }

        private void RestoreVisual()
        {
            RestoreVisualOverrides();
            if (!m_VisualCaptured) return;

            if (m_Visual != null) m_Visual.enabled = m_OriginalVisualEnabled;
            if (m_Line != null) m_Line.enabled = m_OriginalLineEnabled;
            m_VisualCaptured = false;
            m_VisualShown = false;
        }

        private void OnDisable()
        {
            // Si el interactor se desactiva, no se deja el visual apagado; LateUpdate lo vuelve a gobernar al reactivarse.
            RestoreVisual();
        }

        private void OnDestroy()
        {
            Restore();
        }
    }
}
