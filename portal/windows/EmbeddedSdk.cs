using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;

// The desktop and portable editions use the same pinned Microsoft SDK payload.
// The Evergreen runtime itself belongs to Windows and is never unpacked here.
internal static class EmbeddedSdk
{
    private static readonly object Gate = new object();
    private static readonly List<FileStream> Locks = new List<FileStream>();
    private static Assembly core, forms;
    private static bool initialized;

    private static byte[] Resource(string name)
    {
        using (var source = typeof(EmbeddedSdk).Assembly.GetManifestResourceStream("Silent.WebView2." + name))
        using (var buffer = new MemoryStream())
        {
            if (source == null) throw new InvalidDataException("Missing WebView2 resource " + name);
            source.CopyTo(buffer);
            return buffer.ToArray();
        }
    }

    internal static string Notices()
    {
        return Encoding.UTF8.GetString(Resource("LICENSE.txt")) + Environment.NewLine + Environment.NewLine +
            Encoding.UTF8.GetString(Resource("NOTICE.txt"));
    }

    private static string Digest(Stream data)
    {
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "");
    }

    private static string CacheFolder(string version,bool diagnostic)
    {
        string dir = diagnostic ? Path.GetTempPath() : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        Browser.ValidatePath(dir);
        foreach (string segment in new[] { "SilentBot", "MultiProfile", "WebView2Sdk", version })
        {
            dir = Path.Combine(dir, segment);
            Directory.CreateDirectory(dir);
            Browser.ValidatePath(dir);
        }
        return dir;
    }

    // A parallel startup can finish writing the same file first. Publish complete
    // files only, verify the winning bytes and prevent replacement for this process.
    private static string CacheFile(string directory, string name, byte[] bytes)
    {
        string path = Path.Combine(directory, name);
        if (!File.Exists(path))
        {
            string temp = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".tmp");
            using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                output.Write(bytes, 0, bytes.Length);
            try { File.Move(temp, path); }
            catch (IOException) { if (!File.Exists(path)) throw; }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        Browser.ValidatePath(path);
        var file = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        try
        {
            using (var expected = new MemoryStream(bytes, false))
                if (file.Length != bytes.Length || Digest(file) != Digest(expected))
                    throw new InvalidDataException("WebView2 cache integrity check failed for " + name);
            Locks.Add(file);
            return path;
        }
        catch { file.Dispose(); throw; }
    }

    private static Assembly LoadVerified(string path)
    {
        Assembly sdk = Assembly.LoadFrom(path);
        if (!String.Equals(sdk.Location, path, StringComparison.OrdinalIgnoreCase))
            throw new FileLoadException("Unexpected WebView2 SDK location.");
        return sdk;
    }

    private static Assembly Resolve(object sender, ResolveEventArgs args)
    {
        if (core != null && args.Name == core.FullName) return core;
        if (forms != null && args.Name == forms.FullName) return forms;
        return null;
    }

    // No WebView2 type may be needed while the CLR compiles Initialize().
    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void ConfigureLoader(string directory)
    {
        Microsoft.Web.WebView2.Core.CoreWebView2Environment.SetLoaderDllFolderPath(directory);
    }

    internal static void Initialize(bool diagnostic)
    {
        lock (Gate)
        {
            if (initialized) return;
            if (!Environment.Is64BitProcess) throw new PlatformNotSupportedException("Requires Windows x64.");
            const string coreName = "Microsoft.Web.WebView2.Core.dll";
            const string formsName = "Microsoft.Web.WebView2.WinForms.dll";
            const string loaderName = "WebView2Loader.dll";
            byte[] coreBytes = Resource(coreName), formsBytes = Resource(formsName), loaderBytes = Resource(loaderName);
            string directory;
            using (var identity = new MemoryStream())
            {
                foreach (byte[] data in new[] { coreBytes, formsBytes, loaderBytes }) identity.Write(data, 0, data.Length);
                identity.Position = 0;
                directory = CacheFolder(Digest(identity).Substring(0, 24),diagnostic);
            }
            try
            {
                string corePath = CacheFile(directory, coreName, coreBytes);
                string formsPath = CacheFile(directory, formsName, formsBytes);
                CacheFile(directory, loaderName, loaderBytes);
                AppDomain.CurrentDomain.AssemblyResolve += Resolve;
                core = LoadVerified(corePath);
                forms = LoadVerified(formsPath);
                ConfigureLoader(directory);
                initialized = true;
            }
            catch
            {
                AppDomain.CurrentDomain.AssemblyResolve -= Resolve;
                foreach (FileStream file in Locks) file.Dispose();
                Locks.Clear();
                throw;
            }
        }
    }
}
