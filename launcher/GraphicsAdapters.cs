using System.Runtime.InteropServices;

namespace BlitzLauncher;

/// <summary>
/// Lists graphics cards in the order DXGI enumerates them, which is the index the game's
/// d3d12_adapter setting uses. Software adapters are left out, as the game skips them too.
/// </summary>
static class GraphicsAdapters
{
    public sealed record Adapter(int Index, string Name);

    public static List<Adapter> List()
    {
        var result = new List<Adapter>();
        try
        {
            var iid = typeof(IDXGIFactory1).GUID;
            if (CreateDXGIFactory1(ref iid, out var factory) != 0) return result;
            try
            {
                for (int i = 0; factory.EnumAdapters1(i, out var adapter) == 0; i++)
                {
                    try
                    {
                        if (adapter.GetDesc1(out var desc) == 0 && (desc.Flags & 2) == 0)  // DXGI_ADAPTER_FLAG_SOFTWARE
                            result.Add(new Adapter(i, desc.Description.TrimEnd('\0').Trim()));
                    }
                    finally { Marshal.ReleaseComObject(adapter); }
                }
            }
            finally { Marshal.ReleaseComObject(factory); }
        }
        catch (Exception) { }  // No DXGI: the list stays empty and Automatic is used.
        return result;
    }

    [DllImport("dxgi.dll")]
    static extern int CreateDXGIFactory1(ref Guid riid, out IDXGIFactory1 factory);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct DXGI_ADAPTER_DESC1
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Description;
        public uint VendorId, DeviceId, SubSysId, Revision;
        public nuint DedicatedVideoMemory, DedicatedSystemMemory, SharedSystemMemory;
        public uint LuidLow; public int LuidHigh;
        public uint Flags;
    }

    // Vtable order matters: IDXGIObject, then IDXGIFactory, then IDXGIFactory1.
    [ComImport, Guid("770aae78-f26f-4dba-a829-253c83d1b387"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDXGIFactory1
    {
        void SetPrivateData(); void SetPrivateDataInterface(); void GetPrivateData(); void GetParent();
        void EnumAdapters(); void MakeWindowAssociation(); void GetWindowAssociation(); void CreateSwapChain(); void CreateSoftwareAdapter();
        [PreserveSig] int EnumAdapters1(int index, out IDXGIAdapter1 adapter);
        [PreserveSig] int IsCurrent();
    }

    // IDXGIObject, then IDXGIAdapter, then IDXGIAdapter1.
    [ComImport, Guid("29038f61-3839-4626-91fd-086879011a05"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDXGIAdapter1
    {
        void SetPrivateData(); void SetPrivateDataInterface(); void GetPrivateData(); void GetParent();
        void EnumOutputs(); void GetDesc(); void CheckInterfaceSupport();
        [PreserveSig] int GetDesc1(out DXGI_ADAPTER_DESC1 desc);
    }
}
