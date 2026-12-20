import com.getcapacitor.Plugin;
import java.util.ArrayList;
import com.sukytube.plugins.YtDlpPlugin; // Importe o novo plugin

public class MainActivity extends BridgeActivity {
  @Override
  protected List<Plugin> getPlugins() {
    List<Plugin> plugins = new ArrayList<>();
    plugins.add(new YtDlpPlugin()); // Adicione aqui
    return plugins;
  }
}
