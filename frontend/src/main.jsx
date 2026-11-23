import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { Provider, store } from './store'
import { NotificationProvider } from './context/NotificationContext.jsx'
import { NotificationToast } from './components/notifications/NotificationToast.jsx'
import { FeedbackProvider } from './context/FeedbackContext.jsx'
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary variant="page">
      <Provider store={store}>
        <FeedbackProvider>
          <NotificationProvider>
            <App />
            <ErrorBoundary variant="widget">
              <NotificationToast />
            </ErrorBoundary>
          </NotificationProvider>
        </FeedbackProvider>
      </Provider>
    </ErrorBoundary>
  </StrictMode>,
)
