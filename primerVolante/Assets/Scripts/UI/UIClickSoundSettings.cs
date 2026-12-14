using UnityEngine;
using UnityEngine.Audio;

namespace PrimerVolante.UI
{
    /// <summary>
    /// Configuración del clic de los menús (menú principal y menú de pausa). Vive en <c>Assets/Resources</c> porque
    /// <see cref="UIClickSound"/> se instala en runtime y no tiene referencias de escena.
    /// </summary>
    [CreateAssetMenu(fileName = "UIClickSoundSettings", menuName = "Primer Volante/UI Click Sound Settings")]
    public class UIClickSoundSettings : ScriptableObject
    {
        /// <summary>Nombre del asset dentro de <c>Resources</c>.</summary>
        public const string ResourceName = "UIClickSoundSettings";

        [Tooltip("Clip que suena al pulsar un botón del menú.")]
        [SerializeField] private AudioClip m_Clip;

        [Tooltip("Volumen del clic (0 a 1).")]
        [SerializeField, Range(0f, 1f)] private float m_Volume = 0.6f;

        [Tooltip("Grupo del mixer por el que sale el clic (Cabin del VehicleAudioMixer).")]
        [SerializeField] private AudioMixerGroup m_MixerGroup;

        [Tooltip("Ventana (s, tiempo sin escala) en la que dos clics cuentan como uno: el módulo de UI de XRI y el sondeo de hardware pueden disparar la misma pulsación.")]
        [SerializeField, Min(0f)] private float m_DedupeWindow = 0.1f;

        public AudioClip Clip => m_Clip;
        public float Volume => m_Volume;
        public AudioMixerGroup MixerGroup => m_MixerGroup;
        public float DedupeWindow => m_DedupeWindow;
    }
}
