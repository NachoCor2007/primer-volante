using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace PrimerVolante.UI
{
    /// <summary>
    /// Reproductor del clic de un menú: una <see cref="AudioSource"/> 2D por raíz de menú. Se instala en runtime
    /// con <see cref="Install"/> (los menús están como objetos de escena en muchas escenas, así no se editan todas).
    /// Los clics llegan por dos caminos que pueden dispararse con la misma pulsación: el módulo de UI de XRI
    /// (<see cref="UIClickSoundTrigger"/>) y el sondeo de hardware de <c>NewMainMenuController</c> (que llama a
    /// <see cref="PlayClick"/> directo). La ventana de deduplicación es estática para que ambos la compartan.
    /// Solo suena el clic: sin sonido al pasar el rayo por encima.
    /// </summary>
    [DisallowMultipleComponent]
    public class UIClickSound : MonoBehaviour
    {
        private static readonly List<UIClickSound> s_Players = new List<UIClickSound>();
        private static Func<float> s_Clock = DefaultClock;
        private static float s_LastClickTime = float.NegativeInfinity;
        private static int s_PlayCount;
        private static UIClickSoundSettings s_Settings;

        private AudioSource m_Source;

        /// <summary>Cantidad de clics reproducidos desde el inicio del dominio (sin contar los descartados por la ventana).</summary>
        public static int PlayCount => s_PlayCount;

        /// <summary>Settings cargados de <c>Resources</c> (null si el asset no existe).</summary>
        public static UIClickSoundSettings Settings
        {
            get
            {
                if (s_Settings == null) s_Settings = Resources.Load<UIClickSoundSettings>(UIClickSoundSettings.ResourceName);
                return s_Settings;
            }
        }

        /// <summary>AudioSource 2D de este reproductor (null hasta el primer <see cref="Install"/>).</summary>
        public AudioSource Source => m_Source;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void ResetStatics()
        {
            ResetForTests();
        }

        /// <summary>Limpia el estado estático (reproductores, contador y ventana). También restaura el reloj.</summary>
        public static void ResetForTests()
        {
            s_Players.Clear();
            s_Clock = DefaultClock;
            s_LastClickTime = float.NegativeInfinity;
            s_PlayCount = 0;
            s_Settings = null;
        }

        /// <summary>Reemplaza el reloj de la deduplicación (para verificaciones). Null restaura <c>Time.unscaledTime</c>.</summary>
        public static void SetClockForTests(Func<float> clock)
        {
            s_Clock = clock ?? DefaultClock;
        }

        private static float DefaultClock() => Time.unscaledTime;

        /// <summary>
        /// Instala el clic en un menú: un <see cref="UIClickSound"/> en la raíz y un <see cref="UIClickSoundTrigger"/> en cada
        /// <see cref="Button"/> descendiente (inactivos incluidos). Idempotente: se puede volver a llamar después de poblar listas.
        /// </summary>
        public static void Install(Transform menuRoot)
        {
            if (menuRoot == null) return;

            UIClickSound player = menuRoot.GetComponent<UIClickSound>();
            if (player == null) player = menuRoot.gameObject.AddComponent<UIClickSound>();
            player.EnsureSource();
            if (!s_Players.Contains(player)) s_Players.Add(player);

            Button[] buttons = menuRoot.GetComponentsInChildren<Button>(true);
            for (int i = 0; i < buttons.Length; i++)
            {
                if (buttons[i].GetComponent<UIClickSoundTrigger>() == null)
                {
                    buttons[i].gameObject.AddComponent<UIClickSoundTrigger>();
                }
            }
        }

        /// <summary>
        /// Reproduce el clic. Si llega otro dentro de <see cref="UIClickSoundSettings.DedupeWindow"/> se descarta, de modo que
        /// una misma pulsación que entra por los dos caminos suena una sola vez.
        /// </summary>
        public static void PlayClick()
        {
            UIClickSoundSettings settings = Settings;
            if (settings == null || settings.Clip == null) return;

            float now = s_Clock();
            if (now - s_LastClickTime < settings.DedupeWindow) return;
            s_LastClickTime = now;
            s_PlayCount++;

            AudioSource source = FindPlayerSource();
            if (source != null) source.PlayOneShot(settings.Clip, settings.Volume);
        }

        // El último instalado que esté activo: el menú de pausa solo está activo mientras está abierto.
        private static AudioSource FindPlayerSource()
        {
            for (int i = s_Players.Count - 1; i >= 0; i--)
            {
                UIClickSound player = s_Players[i];
                if (player == null)
                {
                    s_Players.RemoveAt(i);
                    continue;
                }

                if (player.m_Source != null && player.gameObject.activeInHierarchy) return player.m_Source;
            }
            return null;
        }

        private void EnsureSource()
        {
            if (m_Source == null) m_Source = GetComponent<AudioSource>();
            if (m_Source == null) m_Source = gameObject.AddComponent<AudioSource>();

            m_Source.playOnAwake = false;
            m_Source.loop = false;
            m_Source.spatialBlend = 0f;
            m_Source.ignoreListenerPause = true;

            UIClickSoundSettings settings = Settings;
            if (settings != null) m_Source.outputAudioMixerGroup = settings.MixerGroup;
        }
    }
}
