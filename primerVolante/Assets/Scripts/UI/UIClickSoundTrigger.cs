using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace PrimerVolante.UI
{
    /// <summary>
    /// Reproduce el clic del menú cuando se pulsa el <see cref="Button"/> del mismo GameObject. Lo agrega
    /// <see cref="UIClickSound.Install"/>. No usa <c>onClick</c>: los controladores de menú llaman a
    /// <c>onClick.RemoveAllListeners()</c> y borrarían el listener. <c>ExecuteEvents</c> invoca todos los handlers del
    /// GameObject, así que convive con el propio <see cref="Button"/>.
    /// </summary>
    [DisallowMultipleComponent]
    [RequireComponent(typeof(Button))]
    public class UIClickSoundTrigger : MonoBehaviour, IPointerClickHandler, ISubmitHandler
    {
        private Button m_Button;

        private Button Button
        {
            get
            {
                if (m_Button == null) m_Button = GetComponent<Button>();
                return m_Button;
            }
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            // Igual que Button.OnPointerClick: solo el botón izquierdo del puntero.
            if (eventData != null && eventData.button != PointerEventData.InputButton.Left) return;
            TryPlay();
        }

        public void OnSubmit(BaseEventData eventData)
        {
            TryPlay();
        }

        private void TryPlay()
        {
            Button button = Button;
            if (button == null || !button.IsInteractable() || !gameObject.activeInHierarchy) return;

            UIClickSound.PlayClick();
        }
    }
}
