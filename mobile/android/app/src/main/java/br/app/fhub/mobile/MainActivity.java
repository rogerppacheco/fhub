package br.app.fhub.mobile;

import android.app.DownloadManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        configurarWebView();
        configurarBotaoVoltar();
    }

    private void configurarWebView() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        WebView webView = getBridge().getWebView();
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            baixarComCookies(url, userAgent, contentDisposition, mimeType);
        });
    }

    private void configurarBotaoVoltar() {
        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                    if (webView != null && webView.canGoBack()) {
                        webView.goBack();
                        return;
                    }
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        );
    }

    /**
     * O DownloadManager não herda o cookie da WebView. O cabeçalho é lido em
     * memória e não é registrado em log.
     */
    private void baixarComCookies(String url, String userAgent, String contentDisposition, String mimeType) {
        try {
            DownloadManager.Request pedido = new DownloadManager.Request(Uri.parse(url));
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) {
                pedido.addRequestHeader("Cookie", cookie);
            }
            if (userAgent != null) {
                pedido.addRequestHeader("User-Agent", userAgent);
            }
            String nome = URLUtil.guessFileName(url, contentDisposition, mimeType);
            if (mimeType != null) {
                pedido.setMimeType(mimeType);
            }
            pedido.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            pedido.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nome);
            DownloadManager gerenciador = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            gerenciador.enqueue(pedido);
            Toast.makeText(this, "Download iniciado", Toast.LENGTH_SHORT).show();
        } catch (Exception erro) {
            Toast.makeText(this, "Não foi possível baixar o arquivo", Toast.LENGTH_SHORT).show();
        }
    }
}
