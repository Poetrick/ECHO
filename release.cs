using System;
using System.Runtime.InteropServices;
class Release {
[DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
static void Main(string[] args){
 int k=int.Parse(args[0]);
 while((GetAsyncKeyState(k)&32768)!=0) System.Threading.Thread.Sleep(12);
}
}
