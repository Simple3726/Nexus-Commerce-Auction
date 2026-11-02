import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { NotificationProvider } from './context/NotificationContext.jsx'
import { NotificationToast } from './components/notifications/NotificationToast.jsx'
import { FeedbackProvider } from './context/FeedbackContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <FeedbackProvider>
      <NotificationProvider>
        <App />
        <NotificationToast />
      </NotificationProvider>
    </FeedbackProvider>
  </StrictMode>,
)
