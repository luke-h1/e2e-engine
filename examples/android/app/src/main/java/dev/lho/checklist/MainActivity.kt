package dev.lho.checklist

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalComposeUiApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Surface(Modifier.fillMaxSize().semantics { testTagsAsResourceId = true }) {
                    Root()
                }
            }
        }
    }
}

@Composable
fun Root() {
    var user by remember { mutableStateOf<String?>(null) }
    val signedIn = user
    if (signedIn == null) {
        SignIn(onSignIn = { user = it })
    } else {
        Checklist(user = signedIn, onSignOut = { user = null })
    }
}

@Composable
fun SignIn(onSignIn: (String) -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var checking by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Column(Modifier.safeDrawingPadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Sign in", style = MaterialTheme.typography.headlineSmall)
        OutlinedTextField(
            value = email, onValueChange = { email = it }, label = { Text("Email") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth().testTag("email"),
        )
        OutlinedTextField(
            value = password, onValueChange = { password = it }, label = { Text("Password") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth().testTag("password"),
        )
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.testTag("error")) }
        Button(
            enabled = email.isNotEmpty() && password.isNotEmpty() && !checking,
            modifier = Modifier.testTag("sign-in"),
            onClick = {
                scope.launch {
                    checking = true
                    delay(800)
                    checking = false
                    if (password == "password") onSignIn(email) else error = "Wrong email or password"
                }
            },
        ) { Text(if (checking) "Signing in…" else "Sign in") }
    }
}

data class Item(val title: String, val done: Boolean = false)

@Composable
fun Checklist(user: String, onSignOut: () -> Unit) {
    val items = remember { mutableStateListOf<Item>() }
    var draft by remember { mutableStateOf("") }

    Column(Modifier.safeDrawingPadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Hi, $user", style = MaterialTheme.typography.headlineSmall)
            TextButton(onClick = onSignOut, modifier = Modifier.testTag("sign-out")) { Text("Sign out") }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = draft, onValueChange = { draft = it }, label = { Text("New item") },
                modifier = Modifier.weight(1f).testTag("new-item"),
            )
            Button(
                enabled = draft.isNotBlank(),
                modifier = Modifier.testTag("add"),
                onClick = { items.add(Item(draft)); draft = "" },
            ) { Text("Add") }
        }
        LazyColumn {
            items(items.size) { i ->
                val item = items[i]
                Text(
                    (if (item.done) "✓ " else "○ ") + item.title,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp)
                        .clickable { items[i] = item.copy(done = !item.done) }
                        .testTag("item-${item.title}"),
                )
            }
        }
        Text("${items.count { it.done }} of ${items.size} done", modifier = Modifier.testTag("summary"))
    }
}
