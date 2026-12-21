from django.urls import path

from .views import (
    CriarBillingPortalSessionView,
    CriarCheckoutSessionView,
    MeuPlanoView,
    stripe_webhook_view,
)

urlpatterns = [
    path('meu-plano/', MeuPlanoView.as_view(), name='billing_meu_plano'),
    path('checkout/', CriarCheckoutSessionView.as_view(), name='billing_checkout'),
    path('portal/', CriarBillingPortalSessionView.as_view(), name='billing_portal'),
    path('webhooks/stripe/', stripe_webhook_view, name='billing_stripe_webhook'),
]
